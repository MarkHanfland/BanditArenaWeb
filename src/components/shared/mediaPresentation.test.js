import assert from 'node:assert/strict'
import test from 'node:test'
import {
  catalogLabel,
  genreFallback,
  isPlayableDemo,
  isRejectedCover,
  packageSizeLabel,
  priceLabel,
  publicRating,
  sessionLengthsLabel,
  versionLabel,
} from './mediaPresentation.js'

test('a placeholder host is not a cover', () => {
  assert.equal(isRejectedCover(''), true)
  assert.equal(isRejectedCover('https://placehold.co/960x640?text=City'), true)
  assert.equal(isRejectedCover('https://cdn.example/cover.jpg'), false)
  assert.equal(genreFallback({ name: 'City Sprint', tags: ['fitness', 'urban'] }).key, 'fitness')
  assert.equal(genreFallback({ name: 'Haunted Horrors' }).key, 'horror')
  assert.equal(genreFallback({ name: 'Alpine Trail Run' }).key, 'trail')
})

test('isPlayableDemo accepts video URLs and rejects image placeholders', () => {
  assert.equal(isPlayableDemo(''), false)
  assert.equal(isPlayableDemo('https://placehold.co/640x360?text=Demo'), false)
  assert.equal(isPlayableDemo('https://cdn.example/banner.png'), false)
  assert.equal(isPlayableDemo('https://cdn.example/trailer.mp4'), true)
  assert.equal(isPlayableDemo('data:video/mp4;base64,AAA'), true)
  assert.equal(
    isPlayableDemo('https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4'),
    true,
  )
})

test('publicRating hides stars until the minimum verified count', () => {
  assert.equal(publicRating({ ratingCount: 2, averageRating: 5 }).showStars, false)
  assert.equal(publicRating({ averageRating: 4.8, ratingCount: 312 }).showStars, true)
  assert.equal(publicRating({ averageRating: 4.8, ratingCount: 312 }).average, 4.8)
  assert.equal(publicRating({ mediaId: 'media-demo-001' }).showStars, true)
  assert.equal(publicRating({ mediaId: 'media-demo-001' }).average, 4.8)
})

test('priceLabel includes the unit', () => {
  assert.equal(priceLabel({}), 'Included')
  assert.equal(priceLabel({ venuePrice: 15 }), '$15.00 / session')
  assert.equal(priceLabel({ pricePerMinute: 0.15 }), '$0.15 / min')
})

test('detail helpers format catalog, size, lengths, and version', () => {
  assert.equal(catalogLabel({ visibility: 'public' }), 'Bandit Catalog')
  assert.equal(catalogLabel({ ownerOrgId: 'org-1' }), 'In-House / Proprietary')
  assert.equal(packageSizeLabel({ packageSizeMb: 1500 }), '1.5 GB')
  assert.equal(sessionLengthsLabel({ sessionLengths: [15, 30, 45] }), '15m, 30m, 45m')
  assert.equal(versionLabel({ version: 2 }), 'v2')
})
