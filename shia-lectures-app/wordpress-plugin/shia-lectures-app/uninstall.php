<?php
// Runs when the plugin is deleted. Audio links stay with their lectures.
defined('WP_UNINSTALL_PLUGIN') || exit;
global $wpdb;
$wpdb->query("DROP TABLE IF EXISTS {$wpdb->prefix}sla_devices");
foreach (['sla_settings', 'sla_alert_queue'] as $option) {
    delete_option($option);
}
delete_transient('sla_index');
delete_transient('sla_popular');
