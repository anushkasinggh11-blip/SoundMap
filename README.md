# SoundMap

See what you hear.

SoundMap is a browser-based workspace for exploring local recordings. It displays waveform peaks, a frequency spectrum, live frequency bars and a spectrogram. Use a shared time selection to listen, mark interesting moments, and export the samples or your analysis.

## Start in VS Code

Open this folder in VS Code. Choose **Terminal → New Terminal** and run:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [http://127.0.0.1:8000/](http://127.0.0.1:8000/). The local server serves the source files. Decoding, visualization, playback, exports and persistence run in the browser.

## Explore a recording

- Choose or drop one recording into the workspace. Play and seek in the transport. Space plays or pauses, the arrow keys move five seconds and Home returns to the start when focus is outside the controls.
- Click a waveform to seek, drag to select, or Shift-drag to pan. Drag either edge of the selection to resize it. Use the Select audio inputs for exact times, and choose Preview selection, Loop selection or Save segment. Stop ends a loop.
- Inspect the amplitude peaks and spectrogram at the same zoom. Change the analysis channel to compare a channel with the mix. The spectrum follows the playhead, including while paused. Live bars read an AnalyserNode while playing.
- Use the silence and activity sliders to classify signal regions. Select or preview a region and save a segment note if you want to keep it. Bookmarks seek to single points and appear as markers along the waveform.
- Open **Compare** and load recording B. Waveforms and players can move independently. Play together schedules both at the same AudioContext time. Use the same playback speeds to keep their transport positions together. Offset is used only for sample comparison.
- Download the current zoom's waveform or spectrogram, JSON or HTML analysis, or a 16-bit PCM WAV selection. Sessions can optionally keep the original encoded file in IndexedDB. Reattach a metadata-only session by choosing the same original audio bytes. Session JSON contains analysis data.

## How the signal is measured

- Canvas uses the minimum and maximum sample over each screen column. A cache of 256-sample extrema reduces redraw work while preserving short spikes.
- Each spectrogram column is an FFT frame centered on its displayed time. A Hann window is the default. A relative dBFS intensity scale maps the measured magnitude. Wide time ranges use evenly spaced frames and a capped column count, so zoom in to inspect short transients more closely.
- Statistics describe decoded samples of the selected analysis channel. Estimated silence is the share of samples with absolute amplitude below the slider threshold. Near-full-scale counts use the 16-bit positive maximum as a reference and do not establish that a signal clipped. Regions describe 50 ms RMS windows and sudden changes between adjacent windows.
- Comparison metrics summarize all channels. Sample differences require equal decoded rates and channel counts. Only overlapping frames count, and offsets round to samples. Direction, timing and browser resampling can change the numeric difference.

## Formats and limits

WAV PCM and float headers can report source bit depth. Browser codec availability controls other formats, including MP3, Ogg and AAC/M4A. When SoundMap can read a supported source rate, it decodes using that rate. Otherwise the browser decodes to 48 kHz and the original rate is shown as unknown. Compressed files can consume much more memory after decoding. Limits are 64 MiB per input and 32 million decoded channel samples per recording.

IndexedDB sessions and LocalStorage defaults belong to the same preview origin and browser profile. The original is kept only when you select that option. Comparisons do not include recording B in reopened workspace sessions. Use the Analysis JSON to keep any comparison metrics available at export time.

## Checks

With Node.js 22 or newer:

```sh
node --test tests/audio.test.mjs
```

## References

- WaveSurfer.js informed waveform interaction patterns and the use of summarized waveform peaks. [WaveSurfer.js](https://github.com/katspaugh/wavesurfer.js)
- Meyda informed the separation of offline short-window feature calculation and live signal analysis. [Meyda](https://github.com/meyda/meyda)
- The browser resamples decoded data to the decoder context rate. [MDN decodeAudioData](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/decodeAudioData)
