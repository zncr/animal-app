jQuery(function ($) {
  function choose(multiple, done) {
    var frame = wp.media({ title: multiple ? 'Choose audio files' : 'Choose an audio file', library: { type: 'audio' }, multiple: multiple });
    frame.on('select', function () {
      done(frame.state().get('selection').toJSON());
    });
    frame.open();
  }
  $('#sla-audio').on('click', '.sla-pick', function () {
    var input = $(this).siblings('.sla-url');
    choose(false, function (files) {
      input.val(files[0].url);
    });
  });
  // Fills the empty rows from the top, going by file name so "01, 02, 10" stay in order.
  $('#sla-many').on('click', function () {
    choose(true, function (files) {
      files.sort(function (a, b) {
        return a.filename.localeCompare(b.filename, undefined, { numeric: true });
      });
      $('#sla-audio .sla-url').filter(function () { return !this.value; }).each(function (i) {
        if (files[i]) this.value = files[i].url;
      });
    });
  });
});
