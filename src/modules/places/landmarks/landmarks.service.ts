import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CacheService } from '../../../common/cache/cache.service';
import type { CircleArea } from '../../../common/geo';
import type { Coordinates } from '../../../domain';
import { Landmark } from '../entities/landmark.entity';
import type { PlacePrediction } from '../places.types';
import {
  landmarkNear,
  listLandmarks,
  landmarkToPrediction,
  matchLandmarks,
  type LandmarkRecord,
} from './landmarks.rules';

export const LANDMARKS_CACHE_KEY = 'landmarks:active';
const LANDMARKS_CACHE_TTL_SECONDS = 60;
/** A pin this close to a landmark is labelled with the landmark's name. */
export const AT_LANDMARK_KM = 0.08;

/** The curated landmarks: searched before any map provider, and used to name a dropped pin. */
@Injectable()
export class LandmarksService {
  constructor(
    @InjectRepository(Landmark)
    private readonly landmarks: Repository<Landmark>,
    private readonly cache: CacheService,
  ) {}

  async search(
    query: string,
    area: CircleArea & { name: string },
    limit: number,
  ): Promise<PlacePrediction[]> {
    const all = await this.active();
    return matchLandmarks(all, query, area, limit).map((landmark) =>
      landmarkToPrediction(landmark, area.name),
    );
  }

  /** All landmarks in the area, A to Z (for the app's "browse landmarks" list). */
  async list(
    area: CircleArea & { name: string },
    limit: number,
  ): Promise<PlacePrediction[]> {
    return listLandmarks(await this.active(), area, limit).map((landmark) =>
      landmarkToPrediction(landmark, area.name),
    );
  }

  /** The address of the landmark at this point, if the point is at one. */
  async addressAt(point: Coordinates): Promise<string | null> {
    return (
      landmarkNear(await this.active(), point, AT_LANDMARK_KM)?.address ?? null
    );
  }

  private async active(): Promise<LandmarkRecord[]> {
    const cached = await this.cache.get<LandmarkRecord[]>(LANDMARKS_CACHE_KEY);
    if (cached) return cached;
    const rows = await this.landmarks.find({ where: { isActive: true } });
    const records = rows.map(
      ({ id, name, aliases, address, lat, lng }): LandmarkRecord => ({
        id,
        name,
        aliases,
        address,
        lat,
        lng,
      }),
    );
    await this.cache.set(
      LANDMARKS_CACHE_KEY,
      records,
      LANDMARKS_CACHE_TTL_SECONDS,
    );
    return records;
  }
}
