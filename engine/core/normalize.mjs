/**
 * Pure scene/beat episode normalizer.
 * Converts 1-beat shorthand scenes into canonical multi-beat scenes without mutating inputs.
 */

function normalizeBeat(beat, beatIndex) {
  const raw = beat && typeof beat === 'object' ? beat : {};
  const dialogue =
    typeof raw.dialogue === 'string'
      ? raw.dialogue
      : raw.dialogue == null
        ? ''
        : String(raw.dialogue);

  return {
    ...raw,
    id: raw.id ?? `beat-${beatIndex + 1}`,
    hudTime: raw.hudTime && typeof raw.hudTime === 'object' ? { ...raw.hudTime } : null,
    meters: Array.isArray(raw.meters)
      ? raw.meters.map((m) => (m && typeof m === 'object' ? { ...m } : m))
      : [],
    dialogue,
    ttsText: raw.ttsText ?? null,
    minDuration: raw.minDuration,
    sfxCues: Array.isArray(raw.sfxCues)
      ? raw.sfxCues.map((c) => (c && typeof c === 'object' ? { ...c } : c))
      : [],
  };
}

function normalizeScene(scene, sceneIndex) {
  const raw = scene && typeof scene === 'object' ? scene : {};
  const hasBeatsArray = Array.isArray(raw.beats);

  if (hasBeatsArray) {
    return {
      ...raw,
      id: raw.id ?? `scene-${sceneIndex + 1}`,
      transitionIn: raw.transitionIn ?? 'none',
      beats: raw.beats.map((beat, idx) => normalizeBeat(beat, idx)),
    };
  }

  const {
    beatId,
    hudTime,
    meters,
    dialogue,
    ttsText,
    minDuration,
    sfxCues,
    ...sceneRest
  } = raw;

  const singleBeat = normalizeBeat(
    {
      id: beatId ?? 'beat-1',
      hudTime,
      meters,
      dialogue,
      ttsText,
      minDuration,
      sfxCues,
    },
    0,
  );

  return {
    ...sceneRest,
    id: raw.id ?? `scene-${sceneIndex + 1}`,
    transitionIn: raw.transitionIn ?? 'none',
    beats: [singleBeat],
  };
}

/**
 * Normalizes an episode definition so every scene exposes a canonical beats[] array.
 * Idempotent and strictly non-mutating.
 * @param {{ scenes: Array<object> }} episode
 * @returns {{ scenes: Array<object> }}
 */
export function normalizeEpisode(episode) {
  if (!episode || !Array.isArray(episode.scenes)) {
    throw new TypeError('Episode must be an object with a scenes array');
  }
  return {
    ...episode,
    scenes: episode.scenes.map((scene, idx) => normalizeScene(scene, idx)),
  };
}
