export interface AngolaProvince {
  name: string;
  capital: string;
  lat: number;
  lng: number;
  municipalities: string[];
}

export const ANGOLA_PROVINCES: AngolaProvince[] = [
  {
    name: 'Luanda',
    capital: 'Luanda',
    lat: -8.839,
    lng: 13.2894,
    municipalities: [
      'Luanda',
      'Belas',
      'Cacuaco',
      'Cazenga',
      'Icolo e Bengo',
      'Kilamba Kiaxi',
      'Quiçama',
      'Talatona',
      'Viana',
    ],
  },
  {
    name: 'Benguela',
    capital: 'Benguela',
    lat: -12.5763,
    lng: 13.4055,
    municipalities: [
      'Benguela',
      'Baía Farta',
      'Balombo',
      'Bocoio',
      'Caimbambo',
      'Catumbela',
      'Chongorói',
      'Cubal',
      'Ganda',
      'Lobito',
    ],
  },
  {
    name: 'Huíla',
    capital: 'Lubango',
    lat: -14.9172,
    lng: 13.4925,
    municipalities: [
      'Lubango',
      'Caconda',
      'Cacula',
      'Caluquembe',
      'Chiange',
      'Chibia',
      'Chicomba',
      'Chipindo',
      'Humpata',
      'Jamba',
      'Matala',
      'Quilengues',
      'Quipungo',
    ],
  },
  {
    name: 'Huambo',
    capital: 'Huambo',
    lat: -12.7761,
    lng: 15.7392,
    municipalities: [
      'Huambo',
      'Bailundo',
      'Caála',
      'Catchiungo',
      'Chicala-Cholohanga',
      'Chinjenje',
      'Ecunha',
      'Londuimbali',
      'Longonjo',
      'Mungo',
      'Ucuma',
    ],
  },
  {
    name: 'Cabinda',
    capital: 'Cabinda',
    lat: -5.55,
    lng: 12.2,
    municipalities: ['Cabinda', 'Belize', 'Buco-Zau', 'Cacongo'],
  },
  {
    name: 'Namibe',
    capital: 'Moçâmedes',
    lat: -15.1961,
    lng: 12.1522,
    municipalities: ['Moçâmedes', 'Bibala', 'Camucuio', 'Tômbwa', 'Virei'],
  },
  {
    name: 'Cuanza Sul',
    capital: 'Sumbe',
    lat: -11.2061,
    lng: 13.8437,
    municipalities: ['Sumbe', 'Amboim', 'Gabela', 'Libolo', 'Porto Amboim', 'Quibala', 'Seles'],
  },
  {
    name: 'Malanje',
    capital: 'Malanje',
    lat: -9.5402,
    lng: 16.341,
    municipalities: ['Malanje', 'Cacuso', 'Calandula', 'Cangandala', 'Kiwaba Nzoji', 'Marimba'],
  },
  {
    name: 'Uíge',
    capital: 'Uíge',
    lat: -7.6087,
    lng: 15.0613,
    municipalities: ['Uíge', 'Bembe', 'Bungo', 'Damba', 'Maquela do Zombo', 'Negage', 'Sanza Pombo'],
  },
  {
    name: 'Zaire',
    capital: 'Mbanza Kongo',
    lat: -6.267,
    lng: 14.2401,
    municipalities: ['Mbanza Kongo', 'Cuimba', 'Nóqui', 'Nzeto', 'Soyo', 'Tomboco'],
  },
  {
    name: 'Bié',
    capital: 'Cuito',
    lat: -12.3833,
    lng: 16.9333,
    municipalities: ['Cuito', 'Andulo', 'Camacupa', 'Catabola', 'Chitembo', 'Cuemba', 'Cunhinga'],
  },
  {
    name: 'Cunene',
    capital: 'Ondjiva',
    lat: -17.0667,
    lng: 15.7333,
    municipalities: ['Cuanhama', 'Cahama', 'Curoca', 'Cuvelai', 'Namacunde', 'Ombadja'],
  },
  {
    name: 'Lunda Norte',
    capital: 'Dundo',
    lat: -7.38,
    lng: 20.8347,
    municipalities: ['Chitato', 'Cambulo', 'Cuango', 'Lucapa', 'Xá-Muteba'],
  },
  {
    name: 'Lunda Sul',
    capital: 'Saurimo',
    lat: -9.6608,
    lng: 20.3916,
    municipalities: ['Saurimo', 'Cacolo', 'Dala', 'Muconda'],
  },
  {
    name: 'Moxico',
    capital: 'Luena',
    lat: -11.7833,
    lng: 19.9167,
    municipalities: ['Moxico', 'Alto Zambeze', 'Bundas', 'Camanongue', 'Léua', 'Luau'],
  },
  {
    name: 'Bengo',
    capital: 'Caxito',
    lat: -8.5785,
    lng: 13.6643,
    municipalities: ['Dande', 'Ambriz', 'Bula Atumba', 'Dembos', 'Nambuangongo', 'Pango Aluquém'],
  },
  {
    name: 'Cuanza Norte',
    capital: 'Ndalatando',
    lat: -9.2978,
    lng: 14.9116,
    municipalities: ['Cazengo', 'Ambaca', 'Banga', 'Bolongongo', 'Cambambe', 'Golungo Alto', 'Lucala'],
  },
  {
    name: 'Cuando Cubango',
    capital: 'Menongue',
    lat: -14.6585,
    lng: 17.691,
    municipalities: ['Menongue', 'Cuito Cuanavale', 'Dirico', 'Mavinga', 'Nancova', 'Rivungo'],
  },
];

export function findNearestProvince(lat: number, lng: number): AngolaProvince {
  let closest = ANGOLA_PROVINCES[0];
  let minDist = Number.POSITIVE_INFINITY;

  for (const province of ANGOLA_PROVINCES) {
    const dLat = province.lat - lat;
    const dLng = province.lng - lng;
    const dist = dLat * dLat + dLng * dLng;
    if (dist < minDist) {
      minDist = dist;
      closest = province;
    }
  }

  return closest;
}

export function getMunicipalitiesForProvince(provinceName: string): string[] {
  const found = ANGOLA_PROVINCES.find((p) => p.name === provinceName);
  return found ? found.municipalities : [];
}
