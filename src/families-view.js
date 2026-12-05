import { createFoundingHeraldry } from "./heraldry.js";

export function getOtherFamiliesForDisplay(state, scenarios = []) {
  const activeId = state?.scenarioId ?? null;

  if (Array.isArray(state?.neighbors) && state.neighbors.length > 0) {
    return state.neighbors
      .filter((neighbor) => neighbor && neighbor.scenarioId !== activeId)
      .sort((a, b) => a.scenarioId.localeCompare(b.scenarioId))
      .map((neighbor) => ({
        id: neighbor.scenarioId,
        familyName: neighbor.familyName,
        placeName: neighbor.placeName,
        residences: (neighbor.residences ?? []).map((residence) => ({
          id: residence.id,
          name: residence.name,
          coords: [...residence.coords],
          opened: Boolean(residence.opened),
          heraldry: residence.heraldry ?? null
        })),
        assets: (neighbor.assets ?? []).map((asset) => ({
          id: asset.id,
          type: asset.type,
          name: asset.name,
          coords: [...asset.coords]
        })),
        projects: (neighbor.projects ?? []).map((project) => ({
          id: project.id,
          type: project.type,
          name: project.name,
          coords: [...project.coords],
          progress: project.progress,
          workRequired: project.workRequired
        })),
        population: (neighbor.people ?? []).filter((person) => person.alive).length,
        controllable: false
      }));
  }

  return (scenarios ?? [])
    .filter((scenario) => scenario && scenario.id !== activeId)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((scenario) => ({
      id: scenario.id,
      familyName: scenario.familyName,
      placeName: scenario.placeName,
      residences: [
        {
          id: "etxe-1",
          name: scenario.familyName,
          coords: [...scenario.center],
          opened: true,
          heraldry: createFoundingHeraldry(scenario)
        }
      ],
      assets: (scenario.assets ?? []).map((asset) => ({
        id: asset.id,
        type: asset.type,
        name: asset.name,
        coords: [...asset.coords]
      })),
      projects: [],
      population: (scenario.people ?? []).length,
      controllable: false
    }));
}
