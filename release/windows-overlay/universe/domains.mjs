// SPDX-License-Identifier: AGPL-3.0-only
import { brandCopy, galaxyTaglines } from './brand.mjs';
export const domains = [
    { id: 'earth', en: 'Earth', zh: '地球', enSub: 'World literature', zhSub: '世界文学', xyz: [1.8, 0.05, 0], radius: 2.28 },
    { id: 'palindrome', en: 'Palindrome', zh: '回文', enSub: 'Language in reflection', zhSub: galaxyTaglines.palindrome, xyz: [-4.2, -2.6, 3.8], radius: 1.13, arms: 2, tilt: .79, roll: -.23 },
    { id: 'poetry', en: 'Poetry', zh: '诗歌', enSub: 'Sound, line and image', zhSub: galaxyTaglines.poetry, xyz: [8.5, 3.45, -4.1], radius: 1.4, arms: 3, tilt: .46, roll: .32 },
    { id: 'acrostic', en: 'Acrostic', zh: '藏头诗', enSub: 'Messages in the margins', zhSub: galaxyTaglines.acrostic, xyz: [8.2, -2.15, 1.6], radius: 1.18, tilt: 1.28, roll: -.35 },
    { id: 'lipogram', en: 'Lipogram', zh: '缺字文', enSub: 'Writing through omission', zhSub: galaxyTaglines.lipogram, xyz: [-3.2, 4.7, -4.8], radius: 1.12, tilt: .51, roll: .29 },
    { id: 'wordplay', en: 'Wordplay', zh: '文字游戏', enSub: 'Patterns and playful forms', zhSub: galaxyTaglines.wordplay, xyz: [4.55, -2.85, 4.12], radius: 1.17, tilt: .43, roll: .32 },
    { id: 'motto', en: 'Mottos', zh: '格言与标语', enSub: 'A thought in a few words', zhSub: galaxyTaglines.motto, xyz: [3.2, 3.94, 3.8], radius: .90, tilt: 1.02, roll: -.19 },
    { id: 'personal', en: brandCopy.myGalaxy[0], zh: brandCopy.myGalaxy[1], enSub: brandCopy.creation[0], zhSub: brandCopy.creation[1], xyz: [-6.8, .2, -8.5], radius: 1.26, arms: 3, tilt: .62, roll: .05 }
];
export const regions = [
    ['Asia', '亚洲', 34, 97], ['Europe', '欧洲', 49, 12], ['North America', '北美洲', 38, -100],
    ['South America', '南美洲', -15, -59], ['Africa', '非洲', 4, 21], ['Oceania', '大洋洲', -25, 139]
];
export const continents = [...regions, ['Antarctica', '南极洲', -76, 0]];
export const domain = id => domains.find(d => d.id === id);
