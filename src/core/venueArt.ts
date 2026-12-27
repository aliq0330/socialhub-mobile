/**
 * Pictures of the real 3D venues (taken by tools/venues/covers.mjs), by venue type id.
 * `card` is the wide picture used in tiles and lists; `hero` is the tall one that fills the home screen.
 */
/* eslint-disable @typescript-eslint/no-require-imports */
const card: Record<string, number> = {
  beach: require('../../assets/canli/beach.webp'),
  cafe: require('../../assets/canli/cafe.webp'),
  'cinema-hall': require('../../assets/canli/cinema.webp'),
  'concert-arena': require('../../assets/canli/concert.webp'),
  festival: require('../../assets/canli/festival.webp'),
  'game-arcade': require('../../assets/canli/arcade.webp'),
  home: require('../../assets/canli/home.webp'),
  nightclub: require('../../assets/canli/club.webp'),
  park: require('../../assets/canli/park.webp'),
  restaurant: require('../../assets/canli/restaurant.webp'),
  'shopping-mall': require('../../assets/canli/mall.webp'),
  stadium: require('../../assets/canli/stadium.webp'),
  'wedding-registry-office': require('../../assets/canli/wedding.webp'),
  'hotel-lobby': require('../../assets/canli/hotel.webp'),
  courtroom: require('../../assets/canli/courtroom.webp'),
};

const hero: Record<string, number> = {
  cafe: require('../../assets/canli/f_cafe.webp'),
  'game-arcade': require('../../assets/canli/f_arcade.webp'),
  'cinema-hall': require('../../assets/canli/f_cinema.webp'),
  'wedding-registry-office': require('../../assets/canli/f_wedding.webp'),
  beach: require('../../assets/canli/f_beach.webp'),
  park: require('../../assets/canli/f_park.webp'),
  nightclub: require('../../assets/canli/f_club.webp'),
  'concert-arena': require('../../assets/canli/f_concert.webp'),
};

/** The wide picture of a venue; venues without their own picture (custom ones) show the park. */
export function venueCardArt(venueId: string): number {
  return card[venueId] ?? card.park!;
}

/** The tall picture of a venue. */
export function venueHeroArt(venueId: string): number {
  return hero[venueId] ?? venueCardArt(venueId);
}
