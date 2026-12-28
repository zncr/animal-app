<?php
/** New lecture alerts, sent through Expo's push service. No names or emails are stored, only a device token. */

namespace ShiaLecturesApp;

defined('ABSPATH') || exit;

const PUSH_URL = 'https://exp.host/--/api/v2/push/send';

function devices_table(): string
{
    global $wpdb;
    return $wpdb->prefix . 'sla_devices';
}

function install_devices_table(): void
{
    global $wpdb;
    require_once ABSPATH . 'wp-admin/includes/upgrade.php';
    dbDelta('CREATE TABLE ' . devices_table() . " (
        token varchar(120) NOT NULL,
        mode varchar(12) NOT NULL,
        speakers text NOT NULL,
        updated datetime NOT NULL,
        PRIMARY KEY  (token)
    ) {$wpdb->get_charset_collate()};");
}

function save_device(string $token, string $mode, array $speakers): bool
{
    global $wpdb;
    if ($mode === 'off') {
        return $wpdb->delete(devices_table(), ['token' => $token]) !== false;
    }
    return $wpdb->replace(devices_table(), [
        'token' => $token,
        'mode' => $mode,
        'speakers' => implode(',', $speakers),
        'updated' => current_time('mysql', true),
    ]) !== false;
}

add_action('wp_after_insert_post', function (int $id, \WP_Post $post, bool $update, ?\WP_Post $before): void {
    if ($post->post_type !== POST_TYPE || $post->post_status !== 'publish' || ($before && $before->post_status === 'publish')) {
        return;
    }
    if (!settings()['alerts'] || get_post_meta($id, '_sla_alerted', true)) {
        return;
    }
    update_post_meta($id, '_sla_alerted', time());
    update_option('sla_alert_queue', array_values(array_unique([...get_option('sla_alert_queue', []), $id])), false);
    // A short wait, so publishing several lectures together sends one alert.
    if (!wp_next_scheduled('sla_send_alerts')) {
        wp_schedule_single_event(time() + 5 * MINUTE_IN_SECONDS, 'sla_send_alerts');
    }
}, 10, 4);

add_action('sla_send_alerts', __NAMESPACE__ . '\\send_alerts');

/** @param array<int,array{id:int,title:string,speakers:int[],speaker:string}> $lectures */
function alert_for(string $token, array $lectures): array
{
    $one = count($lectures) === 1;
    $titles = array_map(fn ($l) => $l['speaker'] === '' ? $l['title'] : "{$l['speaker']}: {$l['title']}", array_slice($lectures, 0, 3));
    return [
        'to' => $token,
        'title' => $one ? ($lectures[0]['speaker'] ?: 'New lecture') : count($lectures) . ' new lectures',
        'body' => $one ? $lectures[0]['title'] : implode("\n", $titles),
        'data' => $one ? ['lecture' => $lectures[0]['id']] : (object) [],
        'channelId' => 'lectures',
    ];
}

function send_alerts(): void
{
    global $wpdb;
    $queue = get_option('sla_alert_queue', []);
    delete_option('sla_alert_queue');
    $lectures = [];
    foreach ($queue as $id) {
        if (get_post_status($id) !== 'publish') {
            continue;
        }
        $terms = get_the_terms($id, 'speaker');
        $terms = is_array($terms) ? $terms : [];
        $lectures[] = [
            'id' => (int) $id,
            'title' => html_entity_decode(get_the_title($id), ENT_QUOTES | ENT_HTML5),
            'speakers' => wp_list_pluck($terms, 'term_id'),
            'speaker' => $terms ? html_entity_decode($terms[0]->name, ENT_QUOTES | ENT_HTML5) : '',
        ];
    }
    if (!$lectures) {
        return;
    }

    $last = '';
    do {
        $rows = $wpdb->get_results($wpdb->prepare(
            'SELECT token, mode, speakers FROM ' . devices_table() . ' WHERE token > %s ORDER BY token LIMIT 100',
            $last
        ));
        $messages = [];
        foreach ($rows as $row) {
            $last = $row->token;
            $follows = array_map('intval', explode(',', $row->speakers));
            $wanted = $row->mode === 'all'
                ? $lectures
                : array_values(array_filter($lectures, fn ($l) => array_intersect($l['speakers'], $follows)));
            if ($wanted) {
                $messages[] = alert_for($row->token, $wanted);
            }
        }
        if ($messages) {
            push($messages);
        }
    } while (count($rows) === 100);
}

function push(array $messages): void
{
    $response = wp_remote_post(PUSH_URL, [
        'timeout' => 20,
        'headers' => ['Content-Type' => 'application/json', 'Accept' => 'application/json'],
        'body' => wp_json_encode($messages),
    ]);
    if (is_wp_error($response) || wp_remote_retrieve_response_code($response) !== 200) {
        error_log('Shia Lectures App: alerts were not sent: ' . (is_wp_error($response) ? $response->get_error_message() : wp_remote_retrieve_response_code($response)));
        return;
    }
    // Tickets come back in the order sent. Phones that removed the app are forgotten.
    $tickets = json_decode(wp_remote_retrieve_body($response), true)['data'] ?? [];
    foreach ($tickets as $i => $ticket) {
        if (($ticket['details']['error'] ?? '') === 'DeviceNotRegistered' && isset($messages[$i])) {
            save_device($messages[$i]['to'], 'off', []);
        }
    }
}
