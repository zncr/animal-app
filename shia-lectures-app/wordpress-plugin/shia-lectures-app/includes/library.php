<?php
/** Reads lectures, their videos and their audio files out of WordPress. */

namespace ShiaLecturesApp;

defined('ABSPATH') || exit;

const VIDEO_PATTERN = '~(?:youtube(?:-nocookie)?\.com/(?:embed/|live/|watch\?(?:[^"\'\s<]*?(?:&|&amp;|&\#0?38;))?v=)|youtu\.be/)([\w-]{11})(?![\w-])~i';

/** @return string[] YouTube ids in the order they appear. */
function video_ids(string $content): array
{
    preg_match_all(VIDEO_PATTERN, $content, $m);
    return array_values(array_unique(array_diff($m[1], ['videoseries'])));
}

/** @return array<string,string> YouTube id => title, from embed code. */
function embed_titles(string $html): array
{
    $titles = [];
    preg_match_all('~<iframe\b[^>]*>~i', $html, $tags);
    foreach ($tags[0] as $tag) {
        if (preg_match(VIDEO_PATTERN, $tag, $id) && preg_match('~\stitle="([^"]*)"~i', $tag, $title)) {
            $titles[$id[1]] = html_entity_decode(html_entity_decode($title[1], ENT_QUOTES | ENT_HTML5), ENT_QUOTES | ENT_HTML5);
        }
    }
    return $titles;
}

/** @return array<string,string> YouTube id => audio URL. */
function audio_files(int $post_id): array
{
    $audio = get_post_meta($post_id, AUDIO_META, true);
    return is_array($audio) ? $audio : [];
}

function set_audio(int $post_id, array $audio): void
{
    $clean = [];
    foreach ($audio as $video => $url) {
        $url = esc_url_raw(trim((string) $url), ['https', 'http']);
        if (preg_match('~^[\w-]{11}$~', (string) $video) && $url !== '') {
            $clean[$video] = $url;
        }
    }
    $clean ? update_post_meta($post_id, AUDIO_META, $clean) : delete_post_meta($post_id, AUDIO_META);
}

/** @return array<int,array{id:string,title:string}> */
function lecture_videos(\WP_Post $post): array
{
    $titles = embed_titles($post->post_content);
    foreach (get_post_meta($post->ID) as $key => $values) {
        if (str_starts_with($key, '_oembed_') && !str_starts_with($key, '_oembed_time_')) {
            $titles += embed_titles((string) $values[0]);
        }
    }
    return array_map(fn ($id) => ['id' => $id, 'title' => $titles[$id] ?? ''], video_ids($post->post_content));
}

/**
 * Every video on the site with enough detail to search it. Rebuilt when a
 * lecture changes.
 *
 * @return array<int,array{video:string,lecture:int,title:string,series:string,speaker:string,about:string}>
 */
function video_index(): array
{
    $index = get_transient('sla_index');
    if (is_array($index)) {
        return $index;
    }
    $index = [];
    for ($page = 1; ; $page++) {
        $posts = get_posts([
            'post_type' => POST_TYPE, 'post_status' => 'publish', 'posts_per_page' => 200, 'paged' => $page,
            'orderby' => 'ID', 'order' => 'ASC', 'suppress_filters' => false,
        ]);
        foreach ($posts as $post) {
            $names = fn (string $tax) => implode(', ', array_map(
                fn ($t) => html_entity_decode($t->name, ENT_QUOTES | ENT_HTML5),
                is_array($terms = get_the_terms($post, $tax)) ? $terms : []
            ));
            $common = [
                'lecture' => $post->ID,
                'series' => html_entity_decode($post->post_title, ENT_QUOTES | ENT_HTML5),
                'speaker' => $names('speaker'),
                'about' => implode(' ', array_filter([$names('season'), $names('yr'), $names('topic'), $names('language')])),
            ];
            foreach (lecture_videos($post) as $video) {
                $index[] = ['video' => $video['id'], 'title' => $video['title']] + $common;
            }
        }
        if (count($posts) < 200) {
            break;
        }
    }
    set_transient('sla_index', $index, WEEK_IN_SECONDS);
    return $index;
}

add_action('save_post_' . POST_TYPE, fn () => delete_transient('sla_index'));
add_action('deleted_post', fn () => delete_transient('sla_index'));

/** The speaker photo, whichever custom field the theme keeps it in. */
function speaker_photo(int $term_id): ?string
{
    foreach (get_term_meta($term_id) as $key => $values) {
        $value = maybe_unserialize($values[0]);
        if ($key[0] !== '_' && is_numeric($value) && wp_attachment_is_image((int) $value)) {
            return wp_get_attachment_image_url((int) $value, 'medium') ?: null;
        }
        if ($key[0] !== '_' && is_string($value) && preg_match('~^https?://\S+\.(?:jpe?g|png|webp)$~i', $value)) {
            return $value;
        }
    }
    return null;
}

/**
 * Bulk upload: an audio file whose name contains a video's YouTube id, such as
 * "iS4cyWnG3zA.mp3", is attached to that video by itself.
 */
add_action('add_attachment', function (int $attachment_id): void {
    if (!str_starts_with((string) get_post_mime_type($attachment_id), 'audio/')) {
        return;
    }
    // WordPress has already tidied the file's name, so ids are tidied the same way.
    $tidy = fn (string $name): string => trim(preg_replace('/-+/', '-', $name), '-_');
    $name = $tidy(pathinfo((string) get_attached_file($attachment_id), PATHINFO_FILENAME));
    foreach (video_index() as $row) {
        $id = $tidy($row['video']);
        if (str_contains($name, $id) && preg_match('~(?<![A-Za-z0-9])' . preg_quote($id, '~') . '(?![A-Za-z0-9])~', $name)) {
            $audio = audio_files($row['lecture']);
            $audio[$row['video']] = wp_get_attachment_url($attachment_id);
            set_audio($row['lecture'], $audio);
            // Moves the modified date on, which is how phones learn of the change.
            wp_update_post(['ID' => $row['lecture']]);
        }
    }
});
