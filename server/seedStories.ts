import { storage } from "./storage";

const SEED_STORIES = [
  {
    title: "Luna's Journey Home",
    content: "Luna, a golden retriever mix, was found wandering the streets for weeks before a kind stranger brought her to a local shelter. After months of rehabilitation and love, Luna found her forever home with a family who adores her. Today she spends her days playing fetch and cuddling on the couch, a far cry from the scared pup who first arrived at the shelter.",
    animalName: "Luna",
    animalEmoji: "🐕",
    imageUrl: "/images/symbols/playful-puppies/dog.png",
    category: "rescue",
    featured: true,
  },
  {
    title: "Saving the Sea Turtles of Hawaii",
    content: "Every year, thousands of sea turtle hatchlings face incredible odds to reach the ocean. Our partner sanctuary in Hawaii has protected over 2,000 nests this season alone. Volunteers patrol beaches nightly during nesting season, ensuring that these ancient creatures have the best chance at survival. Your support helps fund beach patrols and rehabilitation centers for injured turtles.",
    animalName: "Kai the Sea Turtle",
    animalEmoji: "🐢",
    imageUrl: "/images/symbols/hawaii-reef/turtle.png",
    category: "wildlife",
    featured: true,
  },
  {
    title: "Whiskers' Second Chance",
    content: "Whiskers, a 12-year-old tabby cat, was surrendered to a shelter when his elderly owner could no longer care for him. Senior cats often wait the longest for adoption, but Whiskers' gentle nature won over a young couple within days. He now rules their apartment with a velvet paw, proving that older cats have so much love left to give.",
    animalName: "Whiskers",
    animalEmoji: "🐱",
    imageUrl: "/images/symbols/cool-cats/cat.png",
    category: "adoption",
    featured: false,
  },
  {
    title: "The Elephant Sanctuary Project",
    content: "In Southeast Asia, retired logging elephants find peace at dedicated sanctuaries where they can roam freely. These majestic animals, some bearing scars from decades of labor, finally experience what it means to live without chains. Our donations help provide veterinary care, nutritious food, and acres of natural habitat for over 40 rescued elephants.",
    animalName: "Nala the Elephant",
    animalEmoji: "🐘",
    imageUrl: "/images/symbols/safari-adventure/elephant.png",
    category: "sanctuary",
    featured: true,
  },
  {
    title: "Wings of Hope: Eagle Rehabilitation",
    content: "When a bald eagle was found with a broken wing near an Alaskan highway, wildlife rescuers knew time was critical. After three months of expert veterinary care, physical therapy, and countless dedicated volunteers, the eagle took flight once more. This rehabilitation center has successfully treated and released over 500 birds of prey back into the wild.",
    animalName: "Liberty the Eagle",
    animalEmoji: "🦅",
    imageUrl: "/images/symbols/alaska-wild/eagle.png",
    category: "rescue",
    featured: false,
  },
  {
    title: "Penguin Colony Conservation",
    content: "Climate change threatens penguin colonies across Antarctica. Researchers and conservationists work tirelessly to monitor populations, protect breeding grounds, and advocate for marine reserves. Every donation helps fund scientific research that directly influences conservation policy and protects these beloved birds for future generations.",
    animalName: "Emperor Penguins",
    animalEmoji: "🐧",
    imageUrl: "/images/symbols/antarctic-expedition/penguin.png",
    category: "wildlife",
    featured: false,
  },
  {
    title: "Buddy's Farm Sanctuary Story",
    content: "Buddy the cow was rescued from a factory farm just days before being sent to slaughter. Now living at a farm sanctuary, Buddy has become the unofficial greeter, welcoming every visitor with gentle moos and nuzzles. He shares his new home with dozens of other rescued farm animals, each with their own story of survival and second chances.",
    animalName: "Buddy",
    animalEmoji: "🐄",
    imageUrl: "/images/symbols/happy-cows/cow.png",
    category: "sanctuary",
    featured: false,
  },
  {
    title: "Protecting the Last Wild Horses",
    content: "Wild horse herds across the American West face shrinking habitats and controversial management policies. Conservation groups work to protect these iconic animals through habitat preservation, humane population management, and public education. Your support helps ensure that future generations can witness the beauty of wild horses running free.",
    animalName: "Spirit",
    animalEmoji: "🐎",
    imageUrl: "/images/symbols/wild-horses/horse.png",
    category: "wildlife",
    featured: false,
  },
  {
    title: "The Giant Panda Recovery",
    content: "Once on the brink of extinction, giant pandas have made a remarkable comeback thanks to decades of conservation efforts. Breeding programs, habitat restoration, and anti-poaching patrols have helped increase the wild population significantly. This success story shows what's possible when the world comes together for a common cause.",
    animalName: "Mei Mei",
    animalEmoji: "🐼",
    imageUrl: "/images/symbols/panda-paradise/panda.png",
    category: "wildlife",
    featured: false,
  },
  {
    title: "Koala Hospital Heroes",
    content: "After devastating bushfires swept through Australia, wildlife hospitals were overwhelmed with injured koalas. Dedicated veterinarians and volunteers worked around the clock to treat burns, dehydration, and smoke inhalation. Many koalas were nursed back to health and released into safe habitats. Your donations help keep these critical wildlife hospitals running year-round.",
    animalName: "Eucalyptus",
    animalEmoji: "🐨",
    imageUrl: "/images/symbols/outback-adventure/koala.png",
    category: "rescue",
    featured: false,
  },
  {
    title: "The Majestic Lion Pride",
    content: "In the African savanna, a pride of lions faces threats from habitat loss and human-wildlife conflict. Conservation programs create wildlife corridors, work with local communities, and fund anti-poaching units to protect these magnificent cats. Each pride protected helps maintain the delicate balance of the ecosystem they rule.",
    animalName: "Simba",
    animalEmoji: "🦁",
    imageUrl: "/images/symbols/lion-kingdom/lion.png",
    category: "wildlife",
    featured: false,
  },
  {
    title: "Galapagos Tortoise Legacy",
    content: "The giant tortoises of the Galapagos Islands, some living over 150 years, are living links to our planet's prehistoric past. Conservation efforts have brought several subspecies back from near extinction through careful breeding programs and habitat restoration. These ancient creatures remind us of our responsibility to protect all life on Earth.",
    animalName: "Darwin",
    animalEmoji: "🐢",
    imageUrl: "/images/symbols/galapagos-islands/tortoise.png",
    category: "sanctuary",
    featured: false,
  },
];

export async function seedStories() {
  try {
    const count = await storage.getStoryCount();
    if (count > 0) {
      console.log(`Stories already seeded (${count} found), skipping...`);
      return;
    }

    for (const story of SEED_STORIES) {
      await storage.createStory(story);
    }
    console.log(`Seeded ${SEED_STORIES.length} animal stories`);
  } catch (error) {
    console.error("Error seeding stories:", error);
  }
}
