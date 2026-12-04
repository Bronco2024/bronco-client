import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { DEFAULT_MAP_CENTER } from "@/data/lost-found";

const lostIcon = L.divIcon({
  className: "lf-map-pin lf-map-pin--lost",
  html: "<span>!</span>",
  iconSize: [28, 28],
  iconAnchor: [14, 28],
});

const foundIcon = L.divIcon({
  className: "lf-map-pin lf-map-pin--found",
  html: "<span>✓</span>",
  iconSize: [28, 28],
  iconAnchor: [14, 28],
});

/**
 * Interactive Leaflet map for browsing or picking a report location.
 */
const LostFoundMap = ({
  reports = [],
  pickMode = false,
  value,
  onChange,
  onSelectReport,
  height = 360,
}) => {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const pickMarkerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined;

    const center = value?.lat
      ? [value.lat, value.lng]
      : [DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng];

    const map = L.map(containerRef.current, {
      scrollWheelZoom: false,
    }).setView(center, value?.lat ? 13 : 8);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 18,
    }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    if (pickMode) {
      map.on("click", (event) => {
        const next = {
          lat: Number(event.latlng.lat.toFixed(5)),
          lng: Number(event.latlng.lng.toFixed(5)),
        };
        onChange?.(next);
      });
    }

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      pickMarkerRef.current = null;
    };
  }, [pickMode, onChange, value?.lat, value?.lng]);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    reports.forEach((report) => {
      const lat = report.location?.lat;
      const lng = report.location?.lng;
      if (lat == null || lng == null) return;
      const marker = L.marker([lat, lng], {
        icon: report.kind === "lost" ? lostIcon : foundIcon,
      });
      marker.bindPopup(
        `<strong>${report.petName || report.kind}</strong><br/>${
          report.city || ""
        }`
      );
      marker.on("click", () => onSelectReport?.(report));
      marker.addTo(layer);
    });

    if (pickMode && value?.lat != null && value?.lng != null) {
      if (pickMarkerRef.current) {
        pickMarkerRef.current.setLatLng([value.lat, value.lng]);
      } else {
        pickMarkerRef.current = L.marker([value.lat, value.lng], {
          draggable: true,
        }).addTo(map);
        pickMarkerRef.current.on("dragend", (event) => {
          const pos = event.target.getLatLng();
          onChange?.({
            lat: Number(pos.lat.toFixed(5)),
            lng: Number(pos.lng.toFixed(5)),
          });
        });
      }
      map.setView([value.lat, value.lng], Math.max(map.getZoom(), 12));
    }
  }, [reports, pickMode, value, onChange, onSelectReport]);

  return (
    <div
      className="lf-map"
      style={{ height }}
      ref={containerRef}
      role="presentation"
    />
  );
};

export default LostFoundMap;
