/** The CameraSimulator fields for a simulation title started on a lab machine. Any other title is
 * started the same way on every machine: a machine whose camera is the simulator knows that itself. */

export const LOCAL_SIM_PROFILE = 'lab-sim'
export const BOOTSTRAP_SIMULATION_MODE = 'deterministic'
export const BOOTSTRAP_DETERMINISTIC_CONFIG = 'Default'

/** G-199: a simulation title is known by its catalog fields, never by its id. */
export function isExplicitSimulationTitle(media) {
  return Boolean(media?.testMedia || media?.mediaCategory === 'test_simulation')
}

/** Null for an ordinary title, and for a machine that is not a lab simulator. */
export function bootstrapMediaForLocalSim(media, profile) {
  if (profile !== LOCAL_SIM_PROFILE || !isExplicitSimulationTitle(media)) return null
  const simulationMode = media?.simulationMode || BOOTSTRAP_SIMULATION_MODE
  return {
    testMedia: true,
    simulationMode,
    deterministicConfig: media?.deterministicConfig
      || (simulationMode === BOOTSTRAP_SIMULATION_MODE ? BOOTSTRAP_DETERMINISTIC_CONFIG : ''),
    capabilities: ['simulation'],
  }
}
