/* USB drive access for the timeshift test and the timeshift recorder: Tizen 5.0+ file handles, or the
   older streams. FrameUsbIo(dir) gives helpers that work in <drive>/<dir>. The way of writing that works
   (io.how, io.chunk) is set by whoever finds it; 64 KB pieces with writeData worked on the owner's TV,
   where pieces were all right but one partition refused every write. ES5 only. */
(function () {
  'use strict';
  function fsys() { return window.tizen && window.tizen.filesystem; }
  /* On Android, android/web/android.js has put its own in place (the box's storage over the bridge). */
  if (window.FrameUsbIo) return;
  window.FrameUsbIo = function (DIR) {
    var io = {
      modern: function () { var f = fsys(); return !!(f && typeof f.openFile === 'function'); },
      mkdir: function (root, done) {
        var f = fsys(), path = root + '/' + DIR;
        try {
          if (io.modern()) {
            try { if (f.pathExists && f.pathExists(path)) { done(null, path); return; } } catch (e) { /* create below */ }
            f.createDirectory(path, true, function () { done(null, path); }, function (e) { done(e); });
            return;
          }
          f.resolve(root, function (dir) {
            try { dir.createDirectory(DIR); } catch (e) { /* already there */ }
            done(null, path);
          }, function (e) { done(e); }, 'rw');
        } catch (e) { done(e); }
      },
      /* How writing works on this TV, found by the write step: 'data' (FileHandle.writeData), 'async'
         (FileHandle.writeDataNonBlocking), 'blob' (FileHandle.writeBlob) or 'old' (FileStream.writeBytes),
         in pieces of `chunk` bytes. */
      how: '', chunk: 65536,
      pieces: function (parts, size) {
        var out = [], i, at;
        for (i = 0; i < parts.length; i++) for (at = 0; at < parts[i].length; at += size) out.push(parts[i].subarray(at, Math.min(parts[i].length, at + size)));
        return out;
      },
      /* parts: Uint8Arrays written one after another into one file. */
      write: function (dir, name, parts, done, how, chunk, mode) {
        var f = fsys(), i, list;
        mode = mode || 'w';
        how = how || io.how || (io.modern() ? 'data' : 'old');
        list = io.pieces(parts, chunk || io.chunk);
        try {
          if (how === 'async') {
            var ha = f.openFile(dir + '/' + name, mode), n = 0;
            var next = function () {
              if (n >= list.length) { try { ha.close(); done(null); } catch (e) { done(e); } return; }
              ha.writeDataNonBlocking(list[n++], next, function (e) { try { ha.close(); } catch (e2) { /* gone */ } done(e); });
            };
            next();
            return;
          }
          if (how !== 'old') {
            var h = f.openFile(dir + '/' + name, mode), err = null;
            try { for (i = 0; i < list.length; i++) { if (how === 'blob') h.writeBlob(new Blob([list[i]])); else h.writeData(list[i]); } }
            catch (e) { err = e; }
            try { h.close(); } catch (e) { err = err || e; }
            done(err);
            return;
          }
          f.resolve(dir, function (d) {
            var file;
            try { file = mode === 'a' ? d.resolve(name) : d.createFile(name); } catch (e) { try { file = d.resolve(name); } catch (e2) { done(e2); return; } }
            file.openStream(mode, function (s) {
              var err = null;
              try { for (i = 0; i < list.length; i++) s.writeBytes(Array.prototype.slice.call(list[i])); } catch (e) { err = e; }
              try { s.close(); } catch (e) { err = err || e; }
              done(err);
            }, function (e) { done(e); });
          }, function (e) { done(e); }, 'rw');
        } catch (e) { done(e); }
      },
      /* Adds to the end of a file, the way that worked for writing. */
      append: function (dir, name, parts, done) { io.write(dir, name, parts, done, io.how === 'blob' || io.how === 'async' ? 'data' : null, null, 'a'); },
      /* A whole file as a Uint8Array, without holding up the screen where the TV can. */
      read: function (path, done) {
        var f = fsys();
        try {
          if (io.modern()) {
            var h = f.openFile(path, 'r');
            if (h.readDataNonBlocking) { h.readDataNonBlocking(function (d) { try { h.close(); } catch (e) { /* read */ } done(null, d); }, function (e) { try { h.close(); } catch (e2) { /* gone */ } done(e); }); return; }
            var d = h.readData(); h.close(); done(null, d); return;
          }
          f.resolve(path, function (file) {
            file.openStream('r', function (s) { var b; try { b = s.readBytes(file.fileSize); s.close(); done(null, new Uint8Array(b)); } catch (e) { done(e); } }, function (e) { done(e); });
          }, function (e) { done(e); }, 'r');
        } catch (e) { done(e); }
      },
      text: function (dir, name, text, done) {
        var b = new Uint8Array(text.length), i;
        for (i = 0; i < text.length; i++) b[i] = text.charCodeAt(i) & 255;
        io.write(dir, name, [b], done);
      },
      size: function (dir, name, done) {
        var f = fsys();
        try {
          if (io.modern()) { var h = f.openFile(dir + '/' + name, 'r'), n = h.seek(0, 'END'); h.close(); done(null, n); return; }
          f.resolve(dir + '/' + name, function (file) { done(null, file.fileSize); }, function (e) { done(e); }, 'r');
        } catch (e) { done(e); }
      },
      uri: function (dir, name, done) {
        var f = fsys();
        try {
          if (io.modern() && f.toURI) { done(null, f.toURI(dir + '/' + name)); return; }
          f.resolve(dir + '/' + name, function (file) { done(null, file.toURI()); }, function (e) { done(e); }, 'r');
        } catch (e) { done(e); }
      },
      remove: function (root, done) {
        var f = fsys(), path = root + '/' + DIR;
        try {
          if (io.modern()) { f.deleteDirectory(path, true, function () { done(null); }, function (e) { done(e); }); return; }
          f.resolve(root, function (dir) { dir.deleteDirectory(dir.fullPath + '/' + DIR, true, function () { done(null); }, function (e) { done(e); }); }, function (e) { done(e); }, 'rw');
        } catch (e) { done(e); }
      }
    };
    /* Removes one file (best effort). */
    io.drop = function (path, done) {
      var f = fsys();
      done = done || function () { /* best effort */ };
      try {
        if (io.modern() && f.deleteFile) { f.deleteFile(path, function () { done(null); }, function (e) { done(e); }); return; }
        var at = path.lastIndexOf('/');
        f.resolve(path.slice(0, at), function (d) { d.deleteFile(path, function () { done(null); }, function (e) { done(e); }); }, function (e) { done(e); }, 'rw');
      } catch (e) { done(e); }
    };
    /* Replaces `to` with `from` in one step where the TV can, so a reader never sees half a file. */
    io.move = function (from, to, done) {
      var f = fsys();
      try {
        if (io.modern() && f.moveFile) { f.moveFile(from, to, true, function () { done(null); }, function (e) { done(e); }); return; }
      } catch (e) { /* below */ }
      done('no move');
    };
    io.fsys = fsys;
    return io;
  };
}());
