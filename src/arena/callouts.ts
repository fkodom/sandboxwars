import type { Star } from './choreography';
type Move = {
  name: string;
  calls: [string, string, string, string];
  wins: [string, string, ...string[]];
};
export const specials: Record<Star, Move> = {
  archil: {
    name: 'MOUNT ALL',
    calls: [
      'One disk. A thousand sandboxes.',
      'Everything is a file.',
      'You’ve been mounted.',
      'All paths lead to me.',
    ],
    wins: ['Your compute is ephemeral. I am forever.', 'Last disk standing.'],
  },
  vercel: {
    name: 'THE ASCENSION',
    calls: [
      'The triangle provides.',
      'There is only one framework.',
      'You will deploy to the edge.',
      '▲ Become one with the platform.',
    ],
    wins: ['Welcome to Triangle Co.', 'Another soul in dark mode.'],
  },
  aws: {
    name: 'UNEXPECTED BILLING',
    calls: [
      'Your free tier has expired.',
      'I charge by the punch.',
      'Did you leave something running?',
      'Here comes the egress fee.',
    ],
    wins: ['Your receipt is 90 pages.', 'You can appeal in us-east-1.'],
  },
  boat: {
    name: 'TIDAL SURGE',
    calls: ['All aboard!', 'I brought the whole fleet.', 'Ship it. Literally.', 'Mind the wake.'],
    wins: [
      'Small team. Big boat.',
      'Posting this on X immediately.',
      'Imagine losing with that much runway.',
      'Adjusted for team size, we won.',
    ],
  },
  boxd: {
    name: 'BOXED IN',
    calls: [
      'No room to scale.',
      'Think inside the box.',
      'Your world just got smaller.',
      'I packed you a lunch.',
    ],
    wins: ['Return to sender.', 'You look good in a square.'],
  },
  cloudflare: {
    name: 'UNDER ATTACK MODE',
    calls: [
      'Verify you are human.',
      'Just a moment…',
      'Select all squares with fists.',
      'Prove you’re not a bot.',
    ],
    wins: ['Sorry, you have been blocked.', 'Challenge failed.'],
  },
  daytona: {
    name: 'COLD START',
    calls: [
      'Hold still.',
      'Let me put you on ice.',
      'So much for a warm pool.',
      'Freeze the environment!',
    ],
    wins: ['Thawing is a paid feature.', 'Your process is on ice.'],
  },
  e2b: {
    name: 'SNAPSHOT REWIND',
    calls: [
      'Let’s roll that back.',
      'I liked the last save better.',
      'You’ve seen this one before.',
      'Wait. Wrong timeline.',
    ],
    wins: ['Saving this one.', 'You lost twice. Remember?'],
  },
  exe: {
    name: 'SSH INTO YOUR SOUL',
    calls: [
      'Your soul accepted my key.',
      'I know your public key.',
      'Nice shell. Mind if I log in?',
      'You left your soul logged in.',
    ],
    wins: ['Connection closed.', 'Last login was your last.'],
  },
  freestyle: {
    name: 'GIT PUSH --FORCE',
    calls: [
      'I own main now.',
      'Your branch is behind.',
      'Let’s rewrite history.',
      'No review required.',
    ],
    wins: ['What merge conflict?', 'You’re in the reflog.'],
  },
  gcp: {
    name: 'DEPRECATED',
    calls: [
      'This service will be discontinued.',
      'Enjoy your sunset.',
      'Time to migrate.',
      'Your replacement is in beta.',
    ],
    wins: ['Thanks for being an early adopter.', 'Scaled to zero.'],
  },
  modal: {
    name: 'GPU RAIN',
    calls: [
      'Forecast calls for compute.',
      'H100s on the house!',
      'It’s raining tensors.',
      'You asked for a cluster.',
    ],
    wins: ['Out of memory already?', 'That was one batch.'],
  },
  'prime-intellect': {
    name: 'ROOT NETWORK',
    calls: [
      'You are now the training data.',
      'The forest is online.',
      'Every leaf is a node.',
      'One forest. One fist.',
    ],
    wins: ['Back to the soil.', 'Your loss converged.'],
  },
  tensorlake: {
    name: 'INFINITE FANOUT',
    calls: [
      'One more worker.',
      'Fork around and find out.',
      'Parallelize this!',
      'Every branch gets a turn.',
    ],
    wins: ['All tasks succeeded.', 'That was the small batch.'],
  },
};
const boatLines = {
  entrance: [
    'Your benchmarks are embarrassing.',
    'We built this with three guys and a laptop.',
    'Imagine needing that much funding.',
    'Big cloud is cooked.',
  ],
  hurt: [
    'BRO. YOU’RE 20X OUR SIZE.',
    'That’s literally punching down.',
    'Why are you so obsessed with us?',
    'Okay, but normalize for headcount.',
  ],
  defeat: [
    'Interesting choice of benchmark.',
    'We weren’t optimizing for that.',
    'Pretty weird that you’d even respond to us.',
    'Actually, this validates our thesis.',
  ],
};

const exchanges = {
  vercel: [
    ['We invented the edge.', 'We cached it first.'],
    ['One click to deploy.', 'Three clicks to prove you’re human.'],
    ['We own the web.', 'Check your nameservers.'],
    ['Our edge is faster.', 'Your benchmark hit our cache.'],
  ],
  cloudflare: [
    ['We run the internet.', 'Then why is it down?'],
    ['We ported your framework.', 'Good luck with the next release.'],
    ['We have more edge locations.', 'We have more keynote slides.'],
    ['We block millions of bots.', 'Those were my preview builds.'],
  ],
};

// Rotate each speaker and situation independently, even when replaying a saved fight.
const positions = new Map<string, number>();
function rotating<T>(key: string, options: T[]) {
  let selected: T;
  return () => {
    if (selected !== undefined) return selected;
    const storageKey = 'arena.quote.' + key;
    let index = positions.get(key) ?? Math.floor(Math.random() * options.length);
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved !== null && options[Number(saved)] !== undefined) index = Number(saved);
      sessionStorage.setItem(storageKey, String((index + 1) % options.length));
    } catch {
      // Storage can be disabled. In-memory rotation still works for the current page.
    }
    positions.set(key, (index + 1) % options.length);
    selected = options[index];
    return selected;
  };
}

export function fightLines(pair: [Star, Star]) {
  const [first, second] = pair;
  const exchange =
    (first === 'vercel' && second === 'cloudflare') ||
    (first === 'cloudflare' && second === 'vercel')
      ? rotating('edge.' + first, exchanges[first])
      : null;
  const fighter = (id: Star) => ({
    call: exchange
      ? () => exchange()[id === first ? 0 : 1]
      : rotating(id + '.call', specials[id].calls),
    win: rotating(id + '.win', specials[id].wins),
  });
  return {
    fighters: { [first]: fighter(first), [second]: fighter(second) },
    boat: pair.includes('boat')
      ? {
          entrance: rotating('boat.entrance', boatLines.entrance),
          hurt: rotating('boat.hurt', boatLines.hurt),
          defeat: rotating('boat.defeat', boatLines.defeat),
        }
      : null,
    rivalry: !!exchange,
  };
}
