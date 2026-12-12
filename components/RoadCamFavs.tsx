"use client";
import { Star } from "lucide-react";
import { roadCamName, type RoadCam } from "@/lib/road-cameras";

/**
 * Starred road cameras, as a row of buttons along the top of the map (under the "กล้องทางหลวง" button).
 * Tap one: the map goes there and the live view opens. Star / unstar from the camera viewer. Hidden while nothing is starred.
 */
export function RoadCamFavs({ cams, onPick }: { cams: RoadCam[]; onPick: (c: RoadCam) => void }) {
  if (cams.length === 0) return null;
  return (
    <div className="camfavs" role="group" aria-label={`กล้องติดดาว ${cams.length} ตัว`}>
      {cams.map((c) => (
        <button key={c.id} type="button" className="camfav-chip" onClick={() => onPick(c)} title={`ดูภาพสด ${roadCamName(c)}`}>
          <Star size={16} fill="currentColor" aria-hidden />
          <span>{roadCamName(c)}</span>
        </button>
      ))}
    </div>
  );
}
