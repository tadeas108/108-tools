# 108 tools

Turns a video or photo into a depth map, in the browser. White is near, black is far. Files stay on your computer.

**Open:** MP4, MOV (H.264, HEVC if your PC can decode it, ProRes), JPEG, PNG, WebP
**Export:** MP4, MOV, 16-bit PNG sequence, PNG, JPEG

## Run it

Download the repository, unzip it and double-click `index.html`. It needs a current Chrome or Edge and a graphics card with WebGPU and 16-bit shader support. There is nothing to install and it works offline.

It also runs from any static host, such as GitHub Pages.

On a Windows laptop with two graphics cards Chrome normally uses the slower one. Set Chrome to **High performance** in Settings > Display > Graphics, or turn on `chrome://flags/#force-high-performance-gpu`.

## What it does

- **Depth map:** near and far limits, gamma, invert, isolate one depth, five colour scales
- **Relight:** darken the scene and send a wave of coloured light through it, from one depth to another
- **Lens flare:** ghosts, star, haze and anamorphic streaks, calculated from real lens designs. They come from the lights in the picture, or from a light you place and move, which nearer things hide
- **Halation:** the red-orange glow around bright light on film
- **Animate, in every mode:** sweep from one depth to another. Pull focus, roll fog in, or run a light scan through the scene. A speed ramp (Montage, Hero, Bullet, Jump cut, Flash in, Flash out or your own, 0.1x to 10x) decides where it rushes and where it lingers. Photos export as looping video
- **Layers:** stack several effects, each with its own settings, animation, opacity and blend mode
- **Presets:** one list of ready-made looks and your own, each marked with its effect, which you can export to a file and import elsewhere
- **Blur:** lens blur with a focus point you click
- **Fog:** fog that thickens with distance, or a fog chiller: cold fog that lies on the ground and flows around things

## How it works

| Step | Method |
|---|---|
| Photos | [Depth Anything V2](https://arxiv.org/abs/2406.09414) Small |
| Video | [Video Depth Anything](https://arxiv.org/abs/2501.12375) Small: windows of 32 frames, 10 shared, least-squares scale and shift, 8-frame cross-fade |
| Edges | [Joint bilateral upsampling](https://www.microsoft.com/en-us/research/?p=156388) |
| Blur | Thin-lens disc, linear in inverse depth ([Wadhwa et al. 2018](https://arxiv.org/abs/1806.04171)), mixed in linear light |
| Fog | I = J·t + A·(1 − t), t = e^(−βz) |
| Lens flare | Ghosts from paraxial ray matrices ([Lee and Eisemann 2013](https://diglib.eg.org/handle/10.1111/v32i4pp001-006)) through two real lens designs, one from [US patent 2,784,643](https://patents.google.com/patent/US2784643A/en); star from the diffraction pattern of the aperture, summed over the visible wavelengths |
| Halation | Reflection at the back of the film base, with the ring at 2·t·tan(asin(1/n)) for a base of thickness t, mostly in the red layer |

The result is *relative inverse depth*. It shows what is nearer, not distances in metres.

Compared with the official PyTorch code on a 60-frame clip at the Fast setting, the depth had a correlation of 0.997 and a mean difference of 0.47 % of the depth range.

## Files

- `index.html`, `app/`: the interface, rendering and export code
- `engine/`: model weights and libraries packed as scripts, so the page can load them without a server

Third-party licences are in [LICENSES.md](LICENSES.md).
