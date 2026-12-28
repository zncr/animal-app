<?php
/**
 * Plugin Name: Shia Lectures App
 * Description: Connects shialectures.org to its mobile app: audio files for lectures, speaker photos, new lecture alerts and the AI lecture finder.
 * Version: 1.0.0
 * Requires at least: 6.0
 * Requires PHP: 8.1
 * License: GPL-2.0-or-later
 */

namespace ShiaLecturesApp;

defined('ABSPATH') || exit;

const POST_TYPE = 'lecture';
const API = 'shia-lectures/v1';
const AUDIO_META = '_sla_audio';

require __DIR__ . '/includes/library.php';
require __DIR__ . '/includes/alerts.php';
require __DIR__ . '/includes/finder.php';
require __DIR__ . '/includes/rest.php';
if (is_admin()) {
    require __DIR__ . '/includes/admin.php';
}

function settings(): array
{
    return wp_parse_args(get_option('sla_settings', []), [
        'api_key' => '',
        'model' => 'claude-opus-5-6',
        'daily_limit' => 100,
        'alerts' => 0,
    ]);
}

/** A key in wp-config.php wins, so it can be kept out of the database. */
function api_key(): string
{
    return defined('SHIA_LECTURES_ANTHROPIC_KEY') ? (string) constant('SHIA_LECTURES_ANTHROPIC_KEY') : (string) settings()['api_key'];
}

register_activation_hook(__FILE__, __NAMESPACE__ . '\\install_devices_table');
