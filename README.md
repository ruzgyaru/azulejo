<img src="icons/128.png" width="64" alt="">

# Azulejo

Living tile patterns for your new tab. WebGL2, zero dependencies.

![Tiles changing and following the mouse](screenshots/demo.gif)

The pattern never stops changing. Drag the mouse to smear it, click to send a wave through the tiles.

| | |
|---|---|
| ![Azulejo style in blue](screenshots/azulejo.jpg) | ![Pixel style in blue](screenshots/pixel.jpg) |
| ![Larger tiles in terracotta](screenshots/terracotta.jpg) | ![Custom yellow with settings open](screenshots/settings.jpg) |

## Install

Made for [Helium](https://helium.computer). It uses the standard Chromium extension API, so other Chromium browsers should work too.

1. Download or clone this repository.
2. Open `helium://extensions` (`chrome://extensions` in Chrome).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the folder.

The extension asks for no permissions and makes no network requests.

## Settings

Click the clock, or press <kbd>H</kbd> after clicking the page once. You can change the style, tile size, speed and color. The tab icon is a random tile in your color.

## Use it on your own page

`tilefield.js` works on its own. `index.html` is a small demo you can open directly.

```html
<canvas id="field" style="width: 100%; height: 100vh"></canvas>
<script src="tilefield.js"></script>
<script>
  const field = new TileField(document.getElementById("field"), {
    set: "azulejo", // or "piksel"
    tile: 48,       // tile size in CSS pixels
    speed: 1,
    maxFps: 60,
    ink: [0.04, 0.15, 0.6], // RGB, 0 to 1
  });

  field.set({ tile: 32 });
  // field.destroy();
</script>
```

## How it works

1. A small simulation stores one pixel per tile. Domain-warped noise sets how dark each tile should be; the mouse and waves disturb it.
2. Each tile picks a motif with matching ink density.
3. Motifs are stored as signed distance fields, so one shape morphs into the next with sharp edges.

## License

[MIT](LICENSE)
