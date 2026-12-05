'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Hospital, Ambulance, Incident } from '@/lib/mockDb';

interface MapComponentProps {
  incident: Incident;
  hospitals: Hospital[];
  ambulances: Ambulance[];
  activeRouteHospitalId: string | null;
  activeAmbulanceId: string | null;
  isDispatched: boolean;
  reroutePulse: boolean;
}

// Fetch real driving road geometry from free OSRM public API (zero API key)
async function fetchRoadRoute(waypoints: [number, number][]): Promise<[number, number][]> {
  try {
    const coordsStr = waypoints.map(([lat, lng]) => `${lng},${lat}`).join(';');
    const url = `https://router.project-osrm.org/route/v1/driving/${coordsStr}?overview=full&geometries=geojson`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) return waypoints;
    const data = await res.json();
    const geoCoords: [number, number][] | undefined = data?.routes?.[0]?.geometry?.coordinates;
    if (geoCoords && geoCoords.length > 1) {
      // GeoJSON is [lng, lat] -> convert to Leaflet [lat, lng]
      return geoCoords.map(([lng, lat]) => [lat, lng]);
    }
  } catch {
    // Graceful fallback if offline
  }
  return waypoints;
}

export default function MapComponent({
  incident,
  hospitals,
  ambulances,
  activeRouteHospitalId,
  activeAmbulanceId,
  isDispatched,
  reroutePulse,
}: MapComponentProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersRef = useRef<{ [key: string]: L.Marker }>({});
  const polylineRef = useRef<L.Polyline | null>(null);
  const currentAmbPosRef = useRef<[number, number] | null>(null);
  const [roadCoords, setRoadCoords] = useState<[number, number][]>([]);

  const updateMapLayers = useCallback(
    (L: typeof import('leaflet'), map: L.Map, activeRoadPoints: [number, number][]) => {
      // 1. Render/Update Incident Marker
      const incidentKey = 'incident';
      if (!markersRef.current[incidentKey]) {
        const incidentIcon = L.divIcon({
          className: 'custom-incident-pin',
          html: `
            <div class="relative flex items-center justify-center">
              <span class="absolute w-8 h-8 rounded-full bg-red-600/60 radar-beacon"></span>
              <div class="relative z-10 flex items-center justify-center w-7 h-7 bg-red-600 rounded-full border-2 border-white shadow-lg text-white">
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4"/><path d="m12 17 .01.01"/><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg>
              </div>
              <div class="absolute -bottom-6 whitespace-nowrap bg-red-950/90 text-red-300 border border-red-500/50 text-[10px] font-bold px-1.5 py-0.5 rounded shadow">
                INCIDENT: MG ROAD
              </div>
            </div>
          `,
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        });

        markersRef.current[incidentKey] = L.marker(incident.location, { icon: incidentIcon }).addTo(map);
      }

      // 2. Render/Update Hospital Markers
      hospitals.forEach((h) => {
        const key = `hosp-${h.id}`;
        const isAssigned = h.id === activeRouteHospitalId;
        const isSurgeFull = h.status === 'SURGE_FULL' || h.traumaBeds === 0;

        let badgeColor = 'bg-emerald-950/90 text-emerald-300 border-emerald-500/60';
        let iconBg = 'bg-emerald-600';
        if (isSurgeFull) {
          badgeColor = 'bg-rose-950/95 text-rose-300 border-rose-500/80 animate-pulse';
          iconBg = 'bg-rose-600';
        } else if (isAssigned) {
          badgeColor = 'bg-cyan-950/95 text-cyan-200 border-cyan-400 ring-2 ring-cyan-500/50';
          iconBg = 'bg-cyan-600';
        }

        const hospHtml = `
          <div class="relative flex flex-col items-center">
            <div class="w-7 h-7 ${iconBg} rounded-lg border border-white/80 shadow-md flex items-center justify-center text-white ${isAssigned ? 'cyan-beacon' : ''}">
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 6v12"/><path d="M6 12h12"/></svg>
            </div>
            <div class="mt-1 whitespace-nowrap ${badgeColor} border text-[9px] font-mono font-bold px-1.5 py-0.5 rounded shadow-lg">
              ${h.name.split(' ')[0]} ${isSurgeFull ? '• FULL' : `• T:${h.traumaBeds} I:${h.icuBeds}`}
            </div>
          </div>
        `;

        const hospIcon = L.divIcon({
          className: 'custom-hosp-pin',
          html: hospHtml,
          iconSize: [120, 40],
          iconAnchor: [60, 14],
        });

        if (!markersRef.current[key]) {
          markersRef.current[key] = L.marker(h.location, { icon: hospIcon }).addTo(map);
        } else {
          markersRef.current[key].setIcon(hospIcon);
        }
      });

      // 3. Render/Update Ambulance Markers
      ambulances.forEach((amb) => {
        const key = `amb-${amb.id}`;
        const isAmbActive = amb.status === 'EN_ROUTE' || amb.status === 'REROUTED';

        const ambIcon = L.divIcon({
          className: 'custom-amb-pin',
          html: `
            <div class="relative flex flex-col items-center">
              <div class="w-6 h-6 ${isAmbActive ? 'bg-amber-500 animate-bounce' : 'bg-slate-700'} rounded-full border border-white shadow flex items-center justify-center text-slate-950 font-black text-[10px]">
                🚑
              </div>
              <div class="mt-0.5 whitespace-nowrap bg-slate-900/90 text-amber-300 border border-amber-500/40 text-[9px] font-mono px-1 py-0.5 rounded">
                ${amb.callSign} (${amb.etaMinutes}m)
              </div>
            </div>
          `,
          iconSize: [80, 36],
          iconAnchor: [40, 12],
        });

        if (!markersRef.current[key]) {
          markersRef.current[key] = L.marker(amb.location, { icon: ambIcon }).addTo(map);
        } else {
          markersRef.current[key].setIcon(ambIcon);
          if (!isDispatched) {
            markersRef.current[key].setLatLng(amb.location);
          }
        }
      });

      // 4. Update Road-Snapped Route Polyline
      if (activeRouteHospitalId && activeRoadPoints.length >= 2) {
        if (polylineRef.current) {
          polylineRef.current.setLatLngs(activeRoadPoints);
          polylineRef.current.setStyle({
            color: reroutePulse ? '#f43f5e' : '#06b6d4',
            weight: 5,
            opacity: 0.92,
            dashArray: reroutePulse ? '10, 8' : undefined,
          });
        } else {
          polylineRef.current = L.polyline(activeRoadPoints, {
            color: '#06b6d4',
            weight: 5,
            opacity: 0.92,
          }).addTo(map);
        }

        map.fitBounds(L.latLngBounds(activeRoadPoints), {
          padding: [55, 55],
          maxZoom: 15,
          animate: true,
        });
      } else if (!activeRouteHospitalId && polylineRef.current) {
        polylineRef.current.remove();
        polylineRef.current = null;
      }
    },
    [incident, hospitals, ambulances, activeRouteHospitalId, isDispatched, reroutePulse]
  );

  useEffect(() => {
    async function initMap() {
      if (typeof window === 'undefined' || !mapContainerRef.current) return;
      if (mapInstanceRef.current) return;

      const L = (await import('leaflet')).default;

      const map = L.map(mapContainerRef.current, {
        center: [12.9685, 77.6035],
        zoom: 13,
        zoomControl: false,
      });

      L.control.zoom({ position: 'bottomright' }).addTo(map);

      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      mapInstanceRef.current = map;
    }

    void initMap();

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // Fetch real driving road coordinates whenever route target changes
  useEffect(() => {
    let cancelled = false;

    async function loadRoadPath() {
      if (!activeRouteHospitalId) {
        setRoadCoords([]);
        currentAmbPosRef.current = null;
        return;
      }

      const targetHospital = hospitals.find((h) => h.id === activeRouteHospitalId);
      const assignedAmb = ambulances.find((a) => a.id === activeAmbulanceId) || ambulances[0];
      if (!targetHospital || !assignedAmb) return;

      const startPos = currentAmbPosRef.current || assignedAmb.location;
      const waypoints: [number, number][] = currentAmbPosRef.current
        ? [startPos, targetHospital.location]
        : [startPos, incident.location, targetHospital.location];

      const snapped = await fetchRoadRoute(waypoints);
      if (!cancelled) {
        setRoadCoords(snapped);
      }
    }

    loadRoadPath();
    return () => {
      cancelled = true;
    };
  }, [activeRouteHospitalId, activeAmbulanceId, isDispatched]);

  // Update markers and road-snapped polyline
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    import('leaflet').then((LModule) => {
      const L = LModule.default;
      updateMapLayers(L, mapInstanceRef.current!, roadCoords);
    });
  }, [updateMapLayers, roadCoords]);

  // Smoothly animate assigned ambulance along actual road vertices
  useEffect(() => {
    if (!isDispatched || !activeAmbulanceId || roadCoords.length < 2) {
      if (!isDispatched) currentAmbPosRef.current = null;
      return;
    }

    const ambKey = `amb-${activeAmbulanceId}`;
    let idx = 0;

    // Step smoothly across road points so full journey takes ~14-18s regardless of vertex count
    const stepSize = Math.max(1, Math.floor(roadCoords.length / 95));

    const interval = setInterval(() => {
      const marker = markersRef.current[ambKey];
      if (!marker) return;

      if (idx >= roadCoords.length - 1) {
        const finalPos = roadCoords[roadCoords.length - 1];
        currentAmbPosRef.current = finalPos;
        marker.setLatLng(finalPos);
        clearInterval(interval);
        return;
      }

      const nextPos = roadCoords[idx];
      currentAmbPosRef.current = nextPos;
      marker.setLatLng(nextPos);
      idx = Math.min(roadCoords.length - 1, idx + stepSize);
    }, 150);

    return () => clearInterval(interval);
  }, [isDispatched, activeAmbulanceId, roadCoords]);

  return (
    <div className="relative w-full h-full min-h-[420px] rounded-xl overflow-hidden border border-slate-800 bg-slate-950 shadow-2xl">
      <div ref={mapContainerRef} className="w-full h-full min-h-[420px]" />

      {/* Top Map Status HUD Overlay */}
      <div className="absolute top-3 left-3 z-[1000] flex items-center gap-2 pointer-events-none">
        <div className="bg-slate-900/90 backdrop-blur-md border border-slate-700/80 px-3 py-1.5 rounded-lg shadow-xl flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
          </span>
          <span className="text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-200">
            OSRM Road-Snapped Live Telemetry
          </span>
        </div>

        {activeRouteHospitalId && (
          <div
            className={`backdrop-blur-md px-3 py-1.5 rounded-lg shadow-xl flex items-center gap-2 border transition-all ${
              reroutePulse
                ? 'bg-rose-950/90 border-rose-500 text-rose-200 animate-pulse'
                : 'bg-cyan-950/90 border-cyan-500/80 text-cyan-200'
            }`}
          >
            <span className="text-[11px] font-mono font-bold tracking-wider">
              {reroutePulse ? '⚡ ROAD ROUTE RE-CALCULATING' : '🛣️ ROAD CORRIDOR LOCKED'}
            </span>
          </div>
        )}
      </div>

      {/* Map Legend Overlay */}
      <div className="absolute bottom-3 left-3 z-[1000] bg-slate-900/90 backdrop-blur-md border border-slate-800 px-3 py-2 rounded-lg shadow-lg flex items-center gap-4 text-[10px] font-mono text-slate-400">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block"></span>
          <span>Incident</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block"></span>
          <span>Hospital Ready</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block"></span>
          <span>Surge Full</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block"></span>
          <span>Ambulance</span>
        </div>
      </div>
    </div>
  );
}
