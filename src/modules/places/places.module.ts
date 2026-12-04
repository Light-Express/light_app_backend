import { Module } from '@nestjs/common';

/** Owns /places/autocomplete and /places/reverse: proxies the OpenStreetMap geocoder, Uyo only. */
@Module({})
export class PlacesModule {}
