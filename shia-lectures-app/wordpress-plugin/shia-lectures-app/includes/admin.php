<?php
/** The settings page, and the audio box on each lecture. */

namespace ShiaLecturesApp;

defined('ABSPATH') || exit;

add_action('admin_menu', function (): void {
    add_options_page('Shia Lectures App', 'Shia Lectures App', 'manage_options', 'shia-lectures-app', __NAMESPACE__ . '\\settings_page');
});

add_action('admin_init', function (): void {
    register_setting('sla', 'sla_settings', ['type' => 'array', 'sanitize_callback' => __NAMESPACE__ . '\\clean_settings']);
});

function clean_settings(mixed $input): array
{
    $old = settings();
    $input = is_array($input) ? $input : [];
    $key = trim((string) ($input['api_key'] ?? ''));
    return [
        // The saved key is never shown, so an empty box means "keep it".
        'api_key' => !empty($input['forget_key']) ? '' : ($key !== '' ? sanitize_text_field($key) : $old['api_key']),
        'model' => isset(MODELS[$input['model'] ?? '']) ? $input['model'] : $old['model'],
        'daily_limit' => max(0, min(10000, (int) ($input['daily_limit'] ?? $old['daily_limit']))),
        'alerts' => empty($input['alerts']) ? 0 : 1,
    ];
}

function settings_page(): void
{
    global $wpdb;
    $s = settings();
    $index = video_index();
    $with_audio = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$wpdb->postmeta} WHERE meta_key = %s", AUDIO_META));
    $devices = (int) $wpdb->get_var('SELECT COUNT(*) FROM ' . devices_table());
    $fixed_key = defined('SHIA_LECTURES_ANTHROPIC_KEY');
    ?>
    <div class="wrap">
        <h1>Shia Lectures App</h1>
        <p><?php echo esc_html(sprintf(
            '%s videos in %s lectures. %s lectures have audio. %s phones receive alerts.',
            number_format_i18n(count($index)),
            number_format_i18n(count(array_unique(array_column($index, 'lecture')))),
            number_format_i18n($with_audio),
            number_format_i18n($devices)
        )); ?></p>
        <form method="post" action="options.php">
            <?php settings_fields('sla'); ?>
            <h2>New lecture alerts</h2>
            <label><input type="checkbox" name="sla_settings[alerts]" value="1" <?php checked($s['alerts']); ?>>
                Alert people about five minutes after a lecture is published</label>
            <h2>AI lecture finder</h2>
            <table class="form-table" role="presentation">
                <tr>
                    <th><label for="sla-key">Anthropic API key</label></th>
                    <td>
                        <?php if ($fixed_key) : ?>
                            <p>Set in wp-config.php.</p>
                        <?php else : ?>
                            <input id="sla-key" type="password" class="regular-text" name="sla_settings[api_key]" autocomplete="new-password"
                                placeholder="<?php echo $s['api_key'] ? 'A key is saved. Type to replace it.' : ''; ?>">
                            <?php if ($s['api_key']) : ?>
                                <p><label><input type="checkbox" name="sla_settings[forget_key]" value="1"> Remove the saved key and turn the finder off</label></p>
                            <?php endif; ?>
                            <p class="description">The finder stays hidden in the app until a key is saved. Create one at platform.claude.com, and set a monthly spending limit there.</p>
                        <?php endif; ?>
                    </td>
                </tr>
                <tr>
                    <th><label for="sla-model">Model</label></th>
                    <td><select id="sla-model" name="sla_settings[model]">
                        <?php foreach (MODELS as $id => $label) : ?>
                            <option value="<?php echo esc_attr($id); ?>" <?php selected($s['model'], $id); ?>><?php echo esc_html($label); ?></option>
                        <?php endforeach; ?>
                    </select></td>
                </tr>
                <tr>
                    <th><label for="sla-limit">Questions per day</label></th>
                    <td><input id="sla-limit" type="number" min="0" max="10000" name="sla_settings[daily_limit]" value="<?php echo esc_attr($s['daily_limit']); ?>">
                        <p class="description">Across everyone using the app. Repeated questions are answered from memory and do not count.</p></td>
                </tr>
            </table>
            <?php submit_button(); ?>
        </form>
        <h2>Adding audio</h2>
        <p>Open a lecture and use the <strong>App audio</strong> box. To add many at once, name each file with its YouTube id,
            for example <code>iS4cyWnG3zA.mp3</code>, and upload them in Media. Each one is attached to its video by itself.</p>
        <p>Only add recordings you have permission to share.</p>
    </div>
    <?php
}

add_action('add_meta_boxes_' . POST_TYPE, function (): void {
    add_meta_box('sla-audio', 'App audio', __NAMESPACE__ . '\\audio_box', POST_TYPE, 'normal');
});

add_action('admin_enqueue_scripts', function (string $hook): void {
    if (in_array($hook, ['post.php', 'post-new.php'], true) && get_current_screen()->post_type === POST_TYPE) {
        wp_enqueue_media();
        wp_enqueue_script('sla-admin', plugins_url('assets/admin.js', __DIR__), ['jquery'], '1.0.0', true);
    }
});

function audio_box(\WP_Post $post): void
{
    $videos = lecture_videos($post);
    $audio = audio_files($post->ID);
    if (!$videos) {
        echo '<p>Add the YouTube videos and save first. Each one will then appear here.</p>';
        return;
    }
    wp_nonce_field('sla_audio', 'sla_audio_nonce');
    echo '<p>Lectures with audio can be played with the screen off and downloaded in the app. Only add recordings you have permission to share.</p>';
    if (count($videos) > 1) {
        echo '<p><button type="button" class="button" id="sla-many">Choose several files, in order</button></p>';
    }
    echo '<table class="widefat striped">';
    foreach ($videos as $i => $video) {
        printf(
            '<tr><td style="width:45%%"><label for="sla-%1$d">%2$d. %3$s</label></td><td><input type="url" class="sla-url" id="sla-%1$d" name="sla_audio[%4$s]" value="%5$s" placeholder="https://" style="width:70%%"> <button type="button" class="button sla-pick">Choose file</button></td></tr>',
            $i,
            $i + 1,
            esc_html($video['title'] ?: $video['id']),
            esc_attr($video['id']),
            esc_attr($audio[$video['id']] ?? '')
        );
    }
    echo '</table>';
}

add_action('save_post_' . POST_TYPE, function (int $id): void {
    if (!isset($_POST['sla_audio_nonce'], $_POST['sla_audio']) || !is_array($_POST['sla_audio'])) {
        return;
    }
    if (!wp_verify_nonce(sanitize_key($_POST['sla_audio_nonce']), 'sla_audio') || !current_user_can('edit_post', $id) || wp_is_post_autosave($id) || wp_is_post_revision($id)) {
        return;
    }
    set_audio($id, wp_unslash($_POST['sla_audio']));
});
