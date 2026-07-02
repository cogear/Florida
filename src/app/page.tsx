'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getSites, getRecentScans } from './actions';
import { RadarScene, type RenderMode } from '@/components/RadarScene';
import type { MapStyle } from '@/components/GroundMap';
import { SiteSelector } from '@/components/SiteSelector';
import { TimeScrubber } from '@/components/TimeScrubber';
import { Legend } from '@/components/Legend';
import { loadFrame, prefetchFrames, type Frame } from '@/components/useScanData';
import { loadVolume, prefetchVolumes, type VolumeFrame } from '@/components/useVolumeData';
import { DEFAULT_SITE_ID } from '@/lib/sites';
import type { ScanMeta, SiteMeta } from '@/lib/types';

const PLAY_INTERVAL_MS = 700;

export default function Page() {
  const [sites, setSites] = useState<SiteMeta[]>([]);
  const [siteId, setSiteId] = useState<string>(DEFAULT_SITE_ID);
  const [scans, setScans] = useState<ScanMeta[]>([]);
  const [index, setIndex] = useState(0);
  const [frame, setFrame] = useState<Frame | null>(null);
  const [volume, setVolume] = useState<VolumeFrame | null>(null);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [fly, setFly] = useState(false);
  const [mode, setMode] = useState<RenderMode>('points');
  const [pointSize, setPointSize] = useState(2.4);
  const [volumeDensity, setVolumeDensity] = useState(0.16);
  const [volumeMinDbz, setVolumeMinDbz] = useState(18);
  const [mapStyle, setMapStyle] = useState<MapStyle>('dark');
  const [vertExaggeration, setVertExaggeration] = useState(5);
  const [elevationDeg, setElevationDeg] = useState(22);
  const [error, setError] = useState<string | null>(null);

  const site = sites.find((s) => s.id === siteId) ?? { id: siteId, name: siteId, lat: 27.7, lon: -82.4, elevMeters: 0 };

  // Load site list once.
  useEffect(() => {
    getSites().then(setSites).catch(() => setError('Could not load radar sites.'));
  }, []);

  // Load the recent-scan list whenever the site changes.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setPlaying(false);
    setFrame(null);
    setVolume(null);
    // Clear immediately so the load effect can't pair the previous site's
    // scan keys with the new siteId while the new list is in flight.
    setScans([]);
    getRecentScans(siteId)
      .then((list) => {
        if (cancelled) return;
        setScans(list);
        setIndex(Math.max(0, list.length - 1)); // newest
        if (list.length === 0) {
          setError('No recent scans found for this site.');
        } else {
          setError(null);
          // warm the newest few frames
          prefetchFrames(siteId, list.slice(-4));
        }
      })
      .catch(() => !cancelled && setError('Could not list recent scans.'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [siteId]);

  // Load data for the current index in the active render mode; keep the previous
  // frame visible until the new one is ready.
  const loadToken = useRef(0);
  useEffect(() => {
    const scan = scans[index];
    if (!scan) return;
    const token = ++loadToken.current;
    setLoading(true);
    const neighbors = [scans[index + 1], scans[index - 1]].filter(Boolean) as ScanMeta[];

    if (mode === 'volume') {
      loadVolume(siteId, scan)
        .then((v) => {
          if (loadToken.current === token) {
            setVolume(v);
            setLoading(false);
          }
        })
        .catch(() => {
          if (loadToken.current === token) {
            setError('Failed to load this scan (volume).');
            setLoading(false);
          }
        });
      prefetchVolumes(siteId, neighbors);
    } else {
      loadFrame(siteId, scan)
        .then((f) => {
          if (loadToken.current === token) {
            setFrame(f);
            setLoading(false);
          }
        })
        .catch(() => {
          if (loadToken.current === token) {
            setError('Failed to load this scan.');
            setLoading(false);
          }
        });
      prefetchFrames(siteId, neighbors);
    }
  }, [siteId, scans, index, mode]);

  // Playback loop.
  useEffect(() => {
    if (!playing || scans.length < 2) return;
    const id = setInterval(() => {
      setIndex((i) => (i + 1) % scans.length);
    }, PLAY_INTERVAL_MS);
    return () => clearInterval(id);
  }, [playing, scans.length]);

  const onSite = useCallback((id: string) => setSiteId(id), []);

  return (
    <main className="app">
      <RadarScene
        mode={mode}
        frame={frame}
        volume={volume}
        site={site}
        fly={fly}
        pointSize={pointSize}
        vertExaggeration={vertExaggeration}
        volumeDensity={volumeDensity}
        volumeMinDbz={volumeMinDbz}
        elevationDeg={elevationDeg}
        onElevationChange={setElevationDeg}
        mapStyle={mapStyle}
      />

      <div className="overlay">
        <div className="panel panel-tl">
          <h1 className="title">
            Florida Storm<span className="title-3d">3D</span>
          </h1>
          <p className="subtitle">Volumetric NEXRAD Level II · fly through the storm</p>

          <SiteSelector sites={sites} value={siteId} onChange={onSite} disabled={loading && scans.length === 0} />

          <div className="field">
            <span className="field-label">Render mode</span>
            <div className="segmented">
              <button
                className={mode === 'points' ? 'seg on' : 'seg'}
                onClick={() => setMode('points')}
              >
                Points
              </button>
              <button
                className={mode === 'volume' ? 'seg on' : 'seg'}
                onClick={() => setMode('volume')}
              >
                Volume
              </button>
            </div>
          </div>

          {mode === 'points' ? (
            <label className="field">
              <span className="field-label">Point size</span>
              <input
                className="range"
                type="range"
                min={0.6}
                max={6}
                step={0.1}
                value={pointSize}
                onChange={(e) => setPointSize(Number(e.target.value))}
              />
            </label>
          ) : (
            <>
              <label className="field">
                <span className="field-label">Cloud density</span>
                <input
                  className="range"
                  type="range"
                  min={0.03}
                  max={0.5}
                  step={0.01}
                  value={volumeDensity}
                  onChange={(e) => setVolumeDensity(Number(e.target.value))}
                />
              </label>
              <label className="field">
                <span className="field-label">Min intensity · {volumeMinDbz} dBZ</span>
                <input
                  className="range"
                  type="range"
                  min={5}
                  max={45}
                  step={1}
                  value={volumeMinDbz}
                  onChange={(e) => setVolumeMinDbz(Number(e.target.value))}
                />
              </label>
            </>
          )}

          <div className="field">
            <span className="field-label">Base map</span>
            <div className="segmented">
              <button className={mapStyle === 'dark' ? 'seg on' : 'seg'} onClick={() => setMapStyle('dark')}>
                Map
              </button>
              <button
                className={mapStyle === 'satellite' ? 'seg on' : 'seg'}
                onClick={() => setMapStyle('satellite')}
              >
                Satellite
              </button>
              <button className={mapStyle === 'off' ? 'seg on' : 'seg'} onClick={() => setMapStyle('off')}>
                Off
              </button>
            </div>
          </div>

          <label className="field">
            <span className="field-label">Vertical exaggeration · {vertExaggeration}×</span>
            <input
              className="range"
              type="range"
              min={1}
              max={12}
              step={0.5}
              value={vertExaggeration}
              onChange={(e) => setVertExaggeration(Number(e.target.value))}
            />
          </label>

          <label className="field">
            <span className="field-label">Viewing angle · {elevationDeg}°</span>
            <input
              className="range"
              type="range"
              min={2}
              max={85}
              step={1}
              value={elevationDeg}
              disabled={fly}
              onChange={(e) => setElevationDeg(Number(e.target.value))}
            />
            <span className="range-ends">
              <span>side-on</span>
              <span>top-down</span>
            </span>
          </label>

          <label className="toggle">
            <input type="checkbox" checked={fly} onChange={(e) => setFly(e.target.checked)} />
            <span>Fly-through mode</span>
          </label>

          <p className="hint">
            {fly
              ? 'WASD/RF to move · drag to look'
              : 'Drag to orbit & tilt · scroll to zoom · right-drag to pan'}
          </p>
          {mapStyle !== 'off' && (
            <p className="hint">
              {mapStyle === 'satellite' ? 'Imagery © Esri' : 'Map © OpenStreetMap contributors © CARTO'}
            </p>
          )}
        </div>

        <div className="panel panel-r">
          <Legend />
        </div>

        {error && <div className="toast">{error}</div>}

        <div className="panel panel-b">
          <TimeScrubber
            scans={scans}
            index={index}
            onIndex={setIndex}
            playing={playing}
            onTogglePlay={() => setPlaying((p) => !p)}
            loading={loading}
          />
        </div>
      </div>
    </main>
  );
}
