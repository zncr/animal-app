<?php
/** What the app reads and sends. */

namespace ShiaLecturesApp;

use WP_Error;
use WP_REST_Request;

defined('ABSPATH') || exit;

/** Counts a use and says whether it is still within the limit. */
function within_limit(string $name, int $limit, int $seconds): bool
{
    $key = 'sla_n_' . md5($name . floor(time() / $seconds));
    $used = (int) get_transient($key);
    if ($used >= $limit) {
        return false;
    }
    set_transient($key, $used + 1, $seconds);
    return true;
}

function visitor(): string
{
    return (string) ($_SERVER['HTTP_CF_CONNECTING_IP'] ?? $_SERVER['REMOTE_ADDR'] ?? '');
}

/** @return int[] */
function popular_lectures(): array
{
    if (!function_exists('pvc_get_most_viewed_posts')) {
        return [];
    }
    $ids = get_transient('sla_popular');
    if (!is_array($ids)) {
        $ids = array_map('intval', wp_list_pluck(pvc_get_most_viewed_posts(['post_type' => POST_TYPE, 'posts_per_page' => 30]) ?: [], 'ID'));
        set_transient('sla_popular', $ids, HOUR_IN_SECONDS);
    }
    return $ids;
}

add_action('rest_api_init', function (): void {
    register_rest_field(POST_TYPE, 'app_audio', [
        'get_callback' => fn ($post) => (object) audio_files($post['id']),
        'schema' => ['type' => 'object', 'description' => 'YouTube id to audio file', 'context' => ['view']],
    ]);
    register_rest_field('speaker', 'app_photo', [
        'get_callback' => fn ($term) => speaker_photo($term['id']) ?? '',
        'schema' => ['type' => 'string', 'context' => ['view']],
    ]);

    register_rest_route(API, '/config', [
        'methods' => 'GET',
        'permission_callback' => '__return_true',
        'callback' => fn () => [
            'ask' => finder_ready(),
            'alerts' => (bool) settings()['alerts'],
            'popular' => popular_lectures(),
        ],
    ]);

    register_rest_route(API, '/devices', [
        'methods' => 'POST',
        'permission_callback' => '__return_true',
        'args' => [
            'token' => ['type' => 'string', 'required' => true, 'pattern' => '^Expo(nent)?PushToken\[[\w:-]{10,100}\]$'],
            'mode' => ['type' => 'string', 'required' => true, 'enum' => ['off', 'following', 'all']],
            'speakers' => ['type' => 'array', 'default' => [], 'maxItems' => 300, 'items' => ['type' => 'integer', 'minimum' => 1]],
        ],
        'callback' => function (WP_REST_Request $request) {
            if (!within_limit('device' . visitor(), 60, HOUR_IN_SECONDS)) {
                return new WP_Error('sla_busy', 'Too many changes. Try again later.', ['status' => 429]);
            }
            return save_device($request['token'], $request['mode'], $request['speakers'])
                ? ['ok' => true]
                : new WP_Error('sla_failed', 'Could not save.', ['status' => 500]);
        },
    ]);

    register_rest_route(API, '/ask', [
        'methods' => 'POST',
        'permission_callback' => '__return_true',
        'args' => ['question' => ['type' => 'string', 'required' => true, 'minLength' => 3, 'maxLength' => 300]],
        'callback' => function (WP_REST_Request $request) {
            if (!finder_ready()) {
                return new WP_Error('sla_off', 'The finder is not set up.', ['status' => 503]);
            }
            $question = trim(preg_replace('~\s+~u', ' ', sanitize_text_field($request['question'])));
            $cache = 'sla_a_' . md5(settings()['model'] . strtolower($question));
            $answer = get_transient($cache);
            if (is_array($answer)) {
                return $answer;
            }
            if (!within_limit('ask' . visitor(), 15, HOUR_IN_SECONDS) || !within_limit('ask-all', (int) settings()['daily_limit'], DAY_IN_SECONDS)) {
                return new WP_Error('sla_limit', 'Question limit reached.', ['status' => 429]);
            }
            try {
                $answer = find_lectures($question);
            } catch (\Throwable $e) {
                // The log keeps the reason. The question itself is not logged.
                error_log('Shia Lectures App finder: ' . get_class($e) . ': ' . $e->getMessage());
                return new WP_Error('sla_failed', 'The finder is not available right now.', ['status' => 502]);
            }
            set_transient($cache, $answer, 3 * DAY_IN_SECONDS);
            return $answer;
        },
    ]);
});
