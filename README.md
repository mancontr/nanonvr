# NanoNVR

The tiniest NVR. Will not waste your CPU with unneeded bloat.
Let your camera do the work.

![Screenshot](/docs/screenshot.jpg)

## Features

- Passthrough recording (RTSP, RTMP, HLS, SRT... anything [MediaMTX](https://github.com/bluenviron/mediamtx) can read)
- Camera Events

That's all! We will not implement transcoding, motion detection, or any other
advanced features that your camera should be doing instead.

Thanks to the limited features we provide, NanoNVR can run on lightweight
devices, such as a Raspberry, even if you're handling multiple 4k cameras.

## Usage

If you'd like to use NanoNVR on your Home Assistant instance, check our [addons](https://github.com/mancontr/nanonvr-hass-addons) page.
This is the recommended way to run the project.

You can also run it through [Docker](https://hub.docker.com/r/mancontr/nanonvr) directly, or as a standard Node project:

```sh
yarn
yarn start
```

When running it as a Node project, you'll need [MediaMTX](https://github.com/bluenviron/mediamtx/releases)
and [ffmpeg](https://ffmpeg.org/) on your `PATH` (or point `MEDIAMTX_BIN` to the MediaMTX binary).

MediaMTX listens on ports 18554 (RTSP), 19935 (RTMP), 18888 (HLS), 19996 (playback) and 19997 (API).
All of them are bound to localhost, except RTSP, which serves the live streams to the network (see below).
If any of those is taken, use `MEDIAMTX_RTSP_PORT`, `MEDIAMTX_RTMP_PORT`, `MEDIAMTX_HLS_PORT`, `MEDIAMTX_PLAYBACK_PORT` or `MEDIAMTX_API_PORT`.

As soon as it starts, it will print the address you can use to access the web interface.

## Integrations

NanoNVR offers a small API to integrate it into other systems, such as the
[Home Assistant integration](https://github.com/mancontr/nanonvr-hass-integration).
It lives under `/api/v1`, and is described in [src/server/controllers/v1.ts](src/server/controllers/v1.ts).

It is protected by the server token, which is generated on the first start and
stored in `nanonvr.yml` (`server.token`). You can set your own with the
`NANONVR_TOKEN` environment variable. The same token gives read access to the
live streams over RTSP: `rtsp://nanonvr:<token>@<host>:18554/<camera id>`.
These are served by NanoNVR, so they never open another connection to the cameras.

When running as a Home Assistant add-on, NanoNVR announces itself, and Home
Assistant offers to set up the integration with no further input.
