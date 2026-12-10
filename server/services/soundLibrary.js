import path from "node:path";
import { fileURLToPath } from "node:url";

const audioDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../audio-assets");

export const soundLibrary = [
  { id: "flute", name: "Soft flute tone", category: "Music", description: "A gentle synthesized flute phrase", filename: "flute.mp3", tags: ["flute", "music", "calm", "meditation"], creator: "Video Generator", license: "Original synthesized audio" },
  { id: "rain-soft", name: "Soft garden rain", category: "Rain", description: "Light rain falling outdoors", filename: "rain-soft.mp3", tags: ["rain", "soft", "garden", "weather", "water"], creator: "barkenov", sourceUrl: "https://freesound.org/people/barkenov/sounds/640655/", license: "CC0 1.0" },
  { id: "water-stream", name: "Small flowing stream", category: "Water", description: "A quiet brook flowing nearby", filename: "water-stream.mp3", tags: ["water", "stream", "brook", "river", "nature"], creator: "SamsterBirdies", sourceUrl: "https://freesound.org/people/SamsterBirdies/sounds/584269/", license: "CC0 1.0" },
  { id: "water-river", name: "River flow", category: "Water", description: "Outdoor river with a distant rumble", filename: "water-river.mp3", tags: ["water", "river", "flow", "nature"], creator: "JW_Audio", sourceUrl: "https://freesound.org/people/JW_Audio/sounds/810231/", license: "CC0 1.0" },
  { id: "wind-breeze", name: "Soft breeze", category: "Nature", description: "A gentle outdoor breeze", filename: "wind-breeze.mp3", tags: ["wind", "breeze", "air", "nature"], creator: "keweldog", sourceUrl: "https://freesound.org/people/keweldog/sounds/181801/", license: "CC0 1.0" },
  { id: "nature-forest-day", name: "Daytime forest", category: "Nature", description: "A calm forest ambience", filename: "nature-forest-day.mp3", tags: ["forest", "birds", "nature", "outdoors", "ambience"], creator: "Sadiquecat", sourceUrl: "https://freesound.org/people/Sadiquecat/sounds/799439/", license: "CC0 1.0" },
  { id: "animals-cat", name: "Cat purring", category: "Animals", description: "A relaxed cat purr", filename: "animals-cat.mp3", tags: ["cat", "animal", "purr", "soft"], creator: "Trautwein", sourceUrl: "https://freesound.org/people/Trautwein/sounds/260881/", license: "CC0 1.0" },
  { id: "home-air-conditioner", name: "Air conditioner hum", category: "Ambience", description: "A steady, quiet indoor hum", filename: "home-air-conditioner.mp3", tags: ["air conditioner", "indoor", "hum", "white noise", "focus"], creator: "TimBahrij", sourceUrl: "https://freesound.org/people/TimBahrij/sounds/234918/", license: "CC0 1.0" },
  { id: "animals-frogs", name: "Frogs at night", category: "Animals", description: "Stylized nighttime frog calls", filename: "animals-frogs.mp3", tags: ["frogs", "night", "animals", "nature"], creator: "Leminno", sourceUrl: "https://github.com/Leminno-org/ambient-sounds-library", license: "CC0 1.0 · synthesized" },
  { id: "fire-camp", name: "Campfire", category: "Nature", description: "A stylized campfire crackle", filename: "fire-camp.mp3", tags: ["fire", "campfire", "crackle", "nature"], creator: "Leminno", sourceUrl: "https://github.com/Leminno-org/ambient-sounds-library", license: "CC0 1.0 · synthesized" },
  { id: "nature-meadow", name: "Quiet meadow", category: "Nature", description: "A stylized, peaceful meadow", filename: "nature-meadow.mp3", tags: ["meadow", "field", "nature", "calm", "birds"], creator: "Leminno", sourceUrl: "https://github.com/Leminno-org/ambient-sounds-library", license: "CC0 1.0 · synthesized" },
  { id: "water-surf", name: "Ocean surf", category: "Water", description: "Slow waves rolling onto shore", filename: "water-surf.mp3", tags: ["ocean", "sea", "waves", "surf", "water"], creator: "Leminno", sourceUrl: "https://github.com/Leminno-org/ambient-sounds-library", license: "CC0 1.0 · synthesized" },
];

const legacySoundIds = { rain: "rain-soft", birds: "nature-forest-day", ocean: "water-surf" };
export const getSoundAsset = (id) => {
  const sound = soundLibrary.find((item) => item.id === (legacySoundIds[id] || id));
  return sound ? { sound, path: path.join(audioDirectory, sound.filename) } : null;
};
