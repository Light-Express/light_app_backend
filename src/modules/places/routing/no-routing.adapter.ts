import { RoutingProvider } from './routing.port';

/** Used when no routing key is set: always "cannot route", so estimates are used. */
export class NoRoutingProvider extends RoutingProvider {
  route(): Promise<null> {
    return Promise.resolve(null);
  }
}
