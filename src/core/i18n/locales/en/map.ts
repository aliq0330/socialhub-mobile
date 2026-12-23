// Texts of the world map (src/features/map)
export default {
  surface: {
    label: 'World map. Drag to look around, pinch to come closer, tap a place.',
    loading: 'Getting the world ready',
    failed: 'The map could not open on this phone, so the list is shown. ({{reason}})',
  },
  bar: {
    list: 'Show as a list',
    venues: 'Venues',
    closer: 'Closer',
    farther: 'Farther',
    whole: 'Show the whole map',
  },
  zones: {
    centre: 'City centre',
    stadium: 'Stadium district',
    parks: 'Parks',
    coast: 'Coast',
  },
  islands: {
    n1: 'Main Island',
    n2: 'Sunrise Island',
    n3: 'Sunset Island',
    n4: 'Seagull Island',
    n5: 'Sail Island',
    n6: 'North Star Island',
    n7: 'Pine Island',
    n8: 'Coral Island',
    n9: 'Lighthouse Island',
    more: 'Island {{n}}',
  },
  areas: {
    cinar: 'Plane Tree Quarter',
    tepe: 'Hill Homes',
    sahil: 'Seaside Homes',
    west: 'West Quarter',
    east: 'East Quarter',
    shore: 'Shore Homes',
  },
  area: {
    soon: 'Land coming soon',
  },
  island: {
    soon: 'Opening soon',
  },
  venue: {
    go: 'Go to the venue',
    resume: 'Back to your room',
  },
} as const;
