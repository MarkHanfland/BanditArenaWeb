/** Local-testing stand-in until a title has live media. The lab-sim machine
 * starts CameraSimulator in deterministic mode for every selected title. */

export const LOCAL_SIM_PROFILE = 'lab-sim'
export const BOOTSTRAP_SIMULATION_MODE = 'deterministic'
export const BOOTSTRAP_DETERMINISTIC_CONFIG = 'Default'

export function isExplicitSimulationTitle(media, mediaId = '') {
  const id = media?.mediaId || mediaId || ''
  return Boolean(
    media?.testMedia
    || media?.mediaCategory === 'test_simulation'
    || String(id).startsWith('media-sim-'),
  )
}

/** Null when this machine plays live media. Otherwise the CameraSimulator fields for this title. */
export function bootstrapMediaForLocalSim(media, profile, mediaId = '') {
  if (profile !== LOCAL_SIM_PROFILE) return null
  const id = media?.mediaId || mediaId || ''
  if (isExplicitSimulationTitle(media, id)) {
    const simulationMode = media?.simulationMode || BOOTSTRAP_SIMULATION_MODE
    return {
      testMedia: true,
      simulationMode,
      deterministicConfig: simulationMode === BOOTSTRAP_SIMULATION_MODE
        ? (media?.deterministicConfig || BOOTSTRAP_DETERMINISTIC_CONFIG)
        : (media?.deterministicConfig || ''),
      capabilities: ['simulation'],
    }
  }
  return {
    testMedia: true,
    simulationMode: BOOTSTRAP_SIMULATION_MODE,
    deterministicConfig: BOOTSTRAP_DETERMINISTIC_CONFIG,
    capabilities: ['simulation'],
  }
}
