# pi-banners

Pompompurin and My Melody startup banners for the pi coding agent.

## Install

From a clone of this repo:

```bash
ln -s "$PWD/banner.ts" ~/.pi/agent/extensions/banner.ts
```

Then run `/reload` in pi. To try it without installing: `pi -e ./banner.ts`.

## Usage

- `/banner`: cycle through the banners
- `/banner purin`, `/banner melody`: pick one
- `/banner off`: restore the built-in header

Pompompurin and My Melody are characters owned by Sanrio. This is an unofficial
fan project, not affiliated with or endorsed by Sanrio.

## License

MIT
