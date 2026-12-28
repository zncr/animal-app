<?php
/**
 * Plugin checks. Needs a throwaway WordPress with the plugin active and some
 * lectures in it, never the live site: php run.php /path/to/wordpress
 */
namespace ShiaLecturesApp;

use Anthropic\Client;
use GuzzleHttp\Psr7\Response;
use Psr\Http\Client\ClientInterface;
use Psr\Http\Message\RequestInterface;
use Psr\Http\Message\ResponseInterface;

$_SERVER += ['HTTP_HOST' => 'localhost', 'REMOTE_ADDR' => '10.0.0.' . random_int(1, 250)];
require $argv[1] . '/wp-load.php';
require_once ABSPATH . 'wp-admin/includes/admin.php';
require_once dirname(__DIR__) . '/shia-lectures-app/includes/admin.php';
require_once dirname(__DIR__) . '/shia-lectures-app/vendor/autoload.php';
global $wpdb;

$failed = 0;
function check(string $what, bool $ok, mixed $got = null): void
{
    global $failed;
    echo $ok ? "ok    $what\n" : "FAIL  $what " . wp_json_encode($got) . "\n";
    $failed += $ok ? 0 : 1;
}
function call(string $method, string $path, array $body = []): \WP_REST_Response
{
    $r = new \WP_REST_Request($method, $path);
    $r->set_header('content-type', 'application/json');
    $r->set_body(wp_json_encode($body));
    return rest_do_request($r);
}

/** Answers in Claude's place and keeps what was sent. */
final class FakeClaude implements ClientInterface
{
    public array $sent = [];
    public function __construct(private array $replies) {}
    public function sendRequest(RequestInterface $request): ResponseInterface
    {
        $this->sent[] = [$request, json_decode((string) $request->getBody(), true)];
        [$stop, $text] = array_shift($this->replies);
        return new Response(200, ['content-type' => 'application/json'], wp_json_encode([
            'id' => 'msg_1', 'type' => 'message', 'role' => 'assistant', 'model' => 'claude-opus-5-6',
            'content' => [['type' => 'thinking', 'thinking' => '', 'signature' => 'x'], ['type' => 'text', 'text' => $text]],
            'stop_reason' => $stop, 'stop_sequence' => null, 'usage' => ['input_tokens' => 1, 'output_tokens' => 1],
        ]));
    }
}

// Videos and audio
check('finds ids in every link style', video_ids('https://youtu.be/iS4cyWnG3zA https://www.youtube.com/watch?app=x&#038;v=kwlIidHTjw0 <iframe src="https://www.youtube.com/embed/_LnKaJqR8Uo?x"> https://www.youtube.com/embed/videoseries?list=1 https://youtu.be/iS4cyWnG3zA')
    === ['iS4cyWnG3zA', 'kwlIidHTjw0', '_LnKaJqR8Uo']);
delete_transient('sla_index');
$t = microtime(true);
$index = video_index();
check(sprintf('indexes %d videos in %.1fs', count($index), microtime(true) - $t), count($index) > 0 && $index[0]['title'] !== '');

$row = $index[0];
$other = array_values(array_filter($index, fn ($r) => $r['lecture'] !== $row['lecture']))[0];
set_audio($row['lecture'], [$row['video'] => 'https://x.org/a.mp3', 'bad' => 'https://x.org/b.mp3', $other['video'] => 'javascript:alert(1)']);
check('keeps only valid audio links', audio_files($row['lecture']) === [$row['video'] => 'https://x.org/a.mp3'], audio_files($row['lecture']));
$data = call('GET', "/wp/v2/lecture/{$row['lecture']}")->get_data();
check('app can read audio', ((array) $data['app_audio']) === [$row['video'] => 'https://x.org/a.mp3']);
$json = wp_json_encode(call('GET', "/wp/v2/lecture/{$other['lecture']}")->get_data()['app_audio']);
check('no audio is an empty object', $json === '{}', $json);

$before = get_post($other['lecture'])->post_modified_gmt;
$odd = array_values(array_filter($index, fn ($r) => preg_match('/^[-_]|--|[-_]$/', $r['video'])));
foreach ([[$other, "lecture {$other['video']}.mp3"], [$odd[0], "{$odd[0]['video']}.mp3"], [$odd[1], "Talk [{$odd[1]['video']}].m4a"]] as [$r, $name]) {
    $file = wp_upload_bits(sanitize_file_name($name), null, 'ID3');
    $attachment = wp_insert_attachment(['post_mime_type' => 'audio/mpeg', 'post_title' => 'x', 'post_status' => 'inherit'], $file['file']);
    check("upload named $name attaches itself", array_keys(audio_files($r['lecture'])) === [$r['video']], audio_files($r['lecture']));
    set_audio($r['lecture'], []);
    wp_delete_attachment($attachment, true);
}
clean_post_cache($other['lecture']);
check('and phones will notice', get_post($other['lecture'])->post_modified_gmt > $before);
set_audio($row['lecture'], []);

// Speaker photo
$speaker = get_terms(['taxonomy' => 'speaker', 'number' => 1, 'hide_empty' => false])[0]->term_id;
check('no photo is an empty string', call('GET', "/wp/v2/speaker/$speaker")->get_data()['app_photo'] === '');
update_term_meta($speaker, 'photo', 'https://x.org/p.jpg');
check('photo is found in a custom field', call('GET', "/wp/v2/speaker/$speaker")->get_data()['app_photo'] === 'https://x.org/p.jpg');
delete_term_meta($speaker, 'photo');

// Settings
update_option('sla_settings', []);
check('finder and alerts start off', array_slice(call('GET', '/shia-lectures/v1/config')->get_data(), 0, 2) === ['ask' => false, 'alerts' => false]);
check('finder refuses without a key', call('POST', '/shia-lectures/v1/ask', ['question' => 'patience'])->get_status() === 503);
update_option('sla_settings', ['api_key' => 'sk-test', 'alerts' => 1]);
check('saving with an empty key box keeps the key', clean_settings(['api_key' => '', 'model' => 'nonsense'])['api_key'] === 'sk-test');
check('unknown models are refused', clean_settings(['model' => 'nonsense'])['model'] === 'claude-opus-5-6');
ob_start(); settings_page(); $html = ob_get_clean();
check('the settings page never shows the key', !str_contains($html, 'sk-test') && str_contains($html, 'A key is saved'));
ob_start(); audio_box(get_post($row['lecture'])); $html = ob_get_clean();
check('the audio box lists the videos', str_contains($html, "sla_audio[{$row['video']}]"));

// Finder
$list = shortlist($index, ['sabr', 'patience', 'steadfast']);
check('shortlist finds patience', $list && count($list) <= SHORTLIST, count($list));
echo '      e.g. ' . implode(' / ', array_map(fn ($r) => $r['title'], array_slice($list, 0, 3))) . "\n";
check('one series cannot fill the shortlist', max(array_count_values(array_column(shortlist($index, ['muharram', 'karbala']), 'lecture'))) <= 4);
check('nothing matches nonsense', shortlist($index, ['zzzz', '', '...']) === []);

$fake = new FakeClaude([['end_turn', '{"phrases":["patience","sabr"]}'], ['end_turn', '{"note":"Here are some.","picks":[{"number":1,"reason":"About patience."},{"number":1,"reason":"again"},{"number":999,"reason":"made up"}]}']]);
$answer = find_lectures('patience for <b>youth</b>', new Client(apiKey: 'sk-test', requestOptions: ['transporter' => $fake, 'maxRetries' => 0]));
check('repeated and made-up picks are dropped', count($answer['picks']) === 1 && $answer['picks'][0]['reason'] === 'About patience.', $answer);
[$http, $sent] = $fake->sent[1];
check('request is well formed', $sent['model'] === 'claude-opus-5-6' && $sent['output_config']['effort'] === 'low' && $sent['output_config']['format']['type'] === 'json_schema'
    && $sent['fallbacks'] === 'default' && $http->getHeaderLine('anthropic-beta') === 'server-side-fallback-2026-07-01' && $http->getHeaderLine('authorization') === 'Bearer sk-test', [$sent, $http->getHeaders()]);
echo '      about ' . round(array_sum(array_map(fn ($s) => strlen(wp_json_encode($s[1], JSON_UNESCAPED_UNICODE)), $fake->sent)) / 3.5) . " tokens in for both steps\n";
try {
    find_lectures('x', new Client(apiKey: 'k', requestOptions: ['transporter' => new FakeClaude([['refusal', '']]), 'maxRetries' => 0]));
    check('a refusal is an error', false);
} catch (\RuntimeException $e) {
    check('a refusal is an error', true);
}
check('questions are length checked', call('POST', '/shia-lectures/v1/ask', ['question' => str_repeat('a', 301)])->get_status() === 400);
$q = 'cached ' . wp_rand();
set_transient('sla_a_' . md5('claude-opus-5-6' . $q), ['note' => 'n', 'picks' => []]);
check('repeat questions are free', call('POST', '/shia-lectures/v1/ask', ['question' => $q])->get_data()['note'] === 'n');
check('limits stop at the limit', within_limit($q, 2, 60) && within_limit($q, 2, 60) && !within_limit($q, 2, 60));

// Alerts
$wpdb->query('TRUNCATE ' . devices_table());
$device = fn (string $name, string $mode, array $speakers = []) => call('POST', '/shia-lectures/v1/devices', ['token' => "ExponentPushToken[$name-000000]", 'mode' => $mode, 'speakers' => $speakers])->get_status();
check('devices register', $device('everyone', 'all') === 200 && $device('follower', 'following', [$speaker]) === 200 && $device('someoneelse', 'following', [999999]) === 200 && $device('gone', 'all') === 200);
check('bad device tokens are refused', call('POST', '/shia-lectures/v1/devices', ['token' => "x' OR 1=1", 'mode' => 'all'])->get_status() === 400);
check('turning alerts off forgets the device', $device('leaver', 'all') === 200 && $device('leaver', 'off') === 200 && (int) $wpdb->get_var('SELECT COUNT(*) FROM ' . devices_table()) === 4);

$pushed = [];
add_filter('pre_http_request', function ($_, $args, $url) use (&$pushed) {
    $messages = json_decode($args['body'], true);
    $pushed[] = [$url, $messages];
    return ['response' => ['code' => 200], 'body' => wp_json_encode(['data' => array_map(
        fn ($m) => str_contains($m['to'], 'gone') ? ['status' => 'error', 'details' => ['error' => 'DeviceNotRegistered']] : ['status' => 'ok'], $messages)])];
}, 10, 3);
delete_option('sla_alert_queue');
$draft = wp_insert_post(['post_type' => POST_TYPE, 'post_status' => 'draft', 'post_title' => 'A &amp; B']);
wp_set_object_terms($draft, [$speaker], 'speaker');
check('drafts do not alert', get_option('sla_alert_queue', []) === []);
wp_publish_post($draft);
check('publishing queues an alert', get_option('sla_alert_queue') === [$draft] && wp_next_scheduled('sla_send_alerts'), get_option('sla_alert_queue'));
send_alerts();
$to = array_column($pushed[0][1] ?? [], null, 'to');
check('alerts go to the right phones', count($pushed) === 1 && count($to) === 3 && !isset($to['ExponentPushToken[someoneelse-000000]']), $pushed);
check('alerts open the lecture', $to['ExponentPushToken[follower-000000]']['data'] === ['lecture' => $draft] && $to['ExponentPushToken[follower-000000]']['body'] === 'A & B');
check('uninstalled phones are forgotten', (int) $wpdb->get_var('SELECT COUNT(*) FROM ' . devices_table()) === 3);
wp_update_post(['ID' => $draft, 'post_title' => 'Edited']);
wp_update_post(['ID' => $draft, 'post_status' => 'draft']);
wp_update_post(['ID' => $draft, 'post_status' => 'publish']);
send_alerts();
check('edits and republishing do not alert again', count($pushed) === 1);
$many = alert_for('t', [['id' => 1, 'title' => 'One', 'speakers' => [], 'speaker' => 'S'], ['id' => 2, 'title' => 'Two', 'speakers' => [], 'speaker' => '']]);
check('several lectures share one alert', $many['title'] === '2 new lectures' && $many['body'] === "S: One\nTwo");
wp_delete_post($draft, true);
$wpdb->query('TRUNCATE ' . devices_table());
delete_option('sla_settings');

echo $failed ? "\n$failed failed\n" : "\nAll passed\n";
exit($failed ? 1 : 0);
