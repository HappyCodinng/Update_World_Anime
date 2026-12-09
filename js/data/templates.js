export const DEFAULT_TEMPLATES = {
  character: [
    {
      id: 'tpl_char_1',
      name: 'Warm Birthday Wish',
      category: 'character',
      isDefault: true,
      updatedAt: '2026-12-10T08:00:00.000Z',
      body: `Happy Birthday, {character_name}! 🎉\n\nToday we celebrate the beloved character from {anime_title}. Born on {birthday_date}, {character_name} continues to inspire fans around the world.\n\nSend your wishes and share your favorite moment! #UpdateWorldAnime #AnimeBirthday`
    },
    {
      id: 'tpl_char_2',
      name: 'Short & Sweet',
      category: 'character',
      isDefault: false,
      updatedAt: '2026-12-09T10:30:00.000Z',
      body: `Happy Birthday to {character_name} from {anime_title}! 🎂\n\nWishing you a day as amazing as your story. #AnimeBirthday`
    }
  ],
  seiyuu: [
    {
      id: 'tpl_sei_1',
      name: 'Seiyuu Spotlight',
      category: 'seiyuu',
      isDefault: true,
      updatedAt: '2026-12-10T09:00:00.000Z',
      body: `Happy Birthday, {seiyuu_name}! 🎙️\n\nKnown for iconic roles like {notable_roles}, {seiyuu_name} has brought so many characters to life. Let's celebrate their special day ({birthday_date})!\n\n#UpdateWorldAnime #SeiyuuBirthday`
    },
    {
      id: 'tpl_sei_2',
      name: 'Simple Greeting',
      category: 'seiyuu',
      isDefault: false,
      updatedAt: '2026-12-08T14:00:00.000Z',
      body: `Happy Birthday, {seiyuu_name}! Thank you for the unforgettable performances. 🎉 #SeiyuuBirthday`
    }
  ]
};

export const DEFAULT_POSTER_TEMPLATES = {
  character: [
    {
      id: 'ptpl_char_1',
      name: 'Emerald Portrait',
      category: 'character',
      isDefault: true,
      updatedAt: '2026-12-10T08:00:00.000Z',
      config: {
        dimensions: '1080 x 1350',
        shape: 'Portrait 4:5',
        portraitPosition: 'Center',
        textColor: 'Emerald Light',
        typography: 'Poppins Bold',
        decorations: 'Soft Glow',
        background: 'Forest Gradient',
        brandLogo: 'Bottom Right'
      }
    },
    {
      id: 'ptpl_char_2',
      name: 'Minimal Dark',
      category: 'character',
      isDefault: false,
      updatedAt: '2026-12-09T08:00:00.000Z',
      config: {
        dimensions: '1080 x 1350',
        shape: 'Portrait 4:5',
        portraitPosition: 'Left',
        textColor: 'White',
        typography: 'Poppins SemiBold',
        decorations: 'Minimal Lines',
        background: 'Dark Solid',
        brandLogo: 'Bottom Left'
      }
    }
  ],
  seiyuu: [
    {
      id: 'ptpl_sei_1',
      name: 'Studio Glow',
      category: 'seiyuu',
      isDefault: true,
      updatedAt: '2026-12-10T08:00:00.000Z',
      config: {
        dimensions: '1080 x 1350',
        shape: 'Portrait 4:5',
        portraitPosition: 'Center',
        textColor: 'Emerald Light',
        typography: 'Poppins Bold',
        decorations: 'Soft Glow',
        background: 'Forest Gradient',
        brandLogo: 'Bottom Right'
      }
    }
  ]
};
