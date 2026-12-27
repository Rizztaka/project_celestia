import { fetchJsonWithResilience } from './http-client';

export interface EnkaFetchResult {
  success: boolean;
  nickname?: string;
  avatarIds: string[];
  unrecognizedIds?: number[];
  /** Preserved raw Enka `avatarInfoList` entries for opt-in lazy gear enrichment (never persisted automatically). */
  rawAvatarInfoList?: unknown[];
  error?: string;
  fetchedAt?: string;
  source?: 'enka.network' | 'allorigins_proxy';
  cancelled?: boolean;
  rateLimited?: boolean;
}

// Complete Enka gameId mapping for all playable characters (including Aether & Lumine)
export const ENKA_ID_MAP: Record<number, string> = {
  10000005: 'Traveler', // Aether
  10000007: 'Traveler', // Lumine
  10000121: 'Aino',
  10000038: 'Albedo',
  10000078: 'Alhaitham',
  10000062: 'Aloy',
  10000148: 'Alyosha',
  10000021: 'Amber',
  10000149: 'Anastasya',
  10000057: 'AratakiItto',
  10000096: 'Arlecchino',
  10000082: 'Baizhu',
  10000014: 'Barbara',
  10000024: 'Beidou',
  10000032: 'Bennett',
  10000072: 'Candace',
  10000088: 'Charlotte',
  10000104: 'Chasca',
  10000090: 'Chevreuse',
  10000094: 'Chiori',
  10000036: 'Chongyun',
  10000107: 'Citlali',
  10000098: 'Clorinde',
  10000067: 'Collei',
  10000125: 'Columbina',
  10000071: 'Cyno',
  10000115: 'Dahlia',
  10000147: 'Danica',
  10000079: 'Dehya',
  10000016: 'Diluc',
  10000039: 'Diona',
  10000068: 'Dori',
  10000123: 'Durin',
  10000099: 'Emilie',
  10000112: 'Escoffier',
  10000051: 'Eula',
  10000076: 'Faruzan',
  10000031: 'Fischl',
  10000120: 'Flins',
  10000085: 'Freminet',
  10000089: 'Furina',
  10000092: 'Gaming',
  10000037: 'Ganyu',
  10000055: 'Gorou',
  10000046: 'HuTao',
  10000110: 'Iansan',
  10000113: 'Ifa',
  10000127: 'Illuga',
  10000116: 'Ineffa',
  10000124: 'Jahoda',
  10000003: 'Jean',
  10000100: 'Kachina',
  10000047: 'KaedeharaKazuha',
  10000015: 'Kaeya',
  10000002: 'KamisatoAyaka',
  10000066: 'KamisatoAyato',
  10000081: 'Kaveh',
  10000042: 'Keqing',
  10000101: 'Kinich',
  10000061: 'Kirara',
  10000029: 'Klee',
  10000056: 'KujouSara',
  10000065: 'KukiShinobu',
  10000108: 'LanYan',
  10000119: 'Lauma',
  10000074: 'Layla',
  10000130: 'Linnea',
  10000006: 'Lisa',
  10000129: 'Lohen',
  10000083: 'Lynette',
  10000084: 'Lyney',
  10000106: 'Mavuika',
  10000080: 'Mika',
  10000136: 'Mitya',
  10000041: 'Mona',
  10000102: 'Mualani',
  10000073: 'Nahida',
  10000091: 'Navia',
  10000122: 'Nefer',
  10000087: 'Neuvillette',
  10000131: 'Nicole',
  10000070: 'Nilou',
  10000027: 'Ningguang',
  10000034: 'Noelle',
  10000150: 'Odette',
  10000105: 'Ororon',
  10000132: 'Prune',
  10000035: 'Qiqi',
  10000052: 'RaidenShogun',
  10000020: 'Razor',
  10000045: 'Rosaria',
  10000133: 'Sandrone',
  10000054: 'SangonomiyaKokomi',
  10000053: 'Sayu',
  10000097: 'Sethos',
  10000063: 'Shenhe',
  10000059: 'ShikanoinHeizou',
  10000095: 'Sigewinne',
  10000114: 'Skirk',
  10000043: 'Sucrose',
  10000033: 'Tartaglia',
  10000050: 'Thoma',
  10000069: 'Tighnari',
  10000137: 'Valeriy',
  10000111: 'Varesa',
  10000128: 'Varka',
  10000022: 'Venti',
  10000143: 'Vesna',
  10000140: 'Vodyanitsa',
  10000075: 'Wanderer',
  10000086: 'Wriothesley',
  10000023: 'Xiangling',
  10000093: 'Xianyun',
  10000026: 'Xiao',
  10000103: 'Xilonen',
  10000025: 'Xingqiu',
  10000044: 'Xinyan',
  10000058: 'YaeMiko',
  10000048: 'Yanfei',
  10000077: 'Yaoyao',
  10000060: 'Yelan',
  10000049: 'Yoimiya',
  10000109: 'YumemizukiMizuki',
  10000064: 'YunJin',
  10000030: 'Zhongli',
  10000126: 'Zibai',
};

/**
 * Parses raw JSON payload returned by Enka.Network API.
 */
export function parseEnkaPayload(
  data: any,
  meta: { fetchedAt?: string; source?: 'enka.network' | 'allorigins_proxy' } = {}
): EnkaFetchResult {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return {
      success: false,
      nickname: 'Traveler',
      avatarIds: [],
      unrecognizedIds: [],
      error: 'Invalid showcase payload received from Enka.',
    };
  }

  // Extract avatar IDs from showAvatarInfoList or avatarInfoList (fallback when detailed showcase is returned)
  const rawList: unknown[] =
    Array.isArray(data?.playerInfo?.showAvatarInfoList) && data.playerInfo.showAvatarInfoList.length > 0
      ? data.playerInfo.showAvatarInfoList.map((a: any) => a?.avatarId)
      : Array.isArray(data?.avatarInfoList) && data.avatarInfoList.length > 0
        ? data.avatarInfoList.map((a: any) => a?.avatarId)
        : [];

  const matchedKeys: string[] = [];
  const seenKeys = new Set<string>();
  const unrecognizedIds: number[] = [];
  const seenUnrecognized = new Set<number>();

  for (const item of rawList) {
    const id = typeof item === 'number' ? item : parseInt(String(item), 10);
    if (Number.isNaN(id)) continue;

    const key = ENKA_ID_MAP[id];
    if (key) {
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        matchedKeys.push(key);
      }
    } else {
      if (!seenUnrecognized.has(id)) {
        seenUnrecognized.add(id);
        unrecognizedIds.push(id);
      }
    }
  }

  const rawAvatarInfoList =
    Array.isArray(data?.avatarInfoList) && data.avatarInfoList.length > 0
      ? data.avatarInfoList
      : undefined;

  return {
    success: true,
    nickname:
      typeof data?.playerInfo?.nickname === 'string' && data.playerInfo.nickname.trim()
        ? data.playerInfo.nickname.trim()
        : 'Traveler',
    avatarIds: matchedKeys,
    unrecognizedIds,
    ...(rawAvatarInfoList ? { rawAvatarInfoList } : {}),
    fetchedAt: meta.fetchedAt ?? new Date().toISOString(),
    source: meta.source ?? 'enka.network',
  };
}

export async function fetchShowcaseFromEnka(
  uid: string,
  options: { signal?: AbortSignal; timeoutMs?: number } = {}
): Promise<EnkaFetchResult> {
  const cleanUid = uid.trim();
  if (!/^\d{9,10}$/.test(cleanUid)) {
    return {
      success: false,
      avatarIds: [],
      unrecognizedIds: [],
      error: 'Invalid UID. Genshin UIDs are 9 or 10 digits.',
    };
  }

  const timeoutMs = options.timeoutMs ?? 6000;
  const directRes = await fetchJsonWithResilience(
    `https://enka.network/api/uid/${cleanUid}`,
    {
      timeoutMs,
      maxRetries: 1,
      signal: options.signal,
      feature: 'enka-uid-sync',
    }
  );

  if (directRes.ok) {
    return parseEnkaPayload(directRes.data, {
      fetchedAt: new Date().toISOString(),
      source: 'enka.network',
    });
  }

  if (directRes.phase === 'cancelled') {
    return {
      success: false,
      avatarIds: [],
      cancelled: true,
      error: 'UID synchronization was cancelled.',
    };
  }

  if (directRes.phase === 'timeout') {
    return {
      success: false,
      avatarIds: [],
      error: 'Network timed out connecting to Enka.',
    };
  }

  if (directRes.status === 404) {
    return {
      success: false,
      avatarIds: [],
      error: 'Player UID not found on Enka. Ensure the UID is correct.',
    };
  }

  if (directRes.status === 429) {
    return {
      success: false,
      avatarIds: [],
      rateLimited: true,
      error: 'Enka rate limit reached. Please wait a moment and try again.',
    };
  }

  if (directRes.status === 424) {
    return {
      success: false,
      avatarIds: [],
      error: 'Enka game data maintenance in progress (HTTP 424). Please retry shortly.',
    };
  }

  if (directRes.status === 400 || directRes.error.code === 'ERR_NETWORK_OFFLINE') {
    return {
      success: false,
      avatarIds: [],
      error: directRes.error.userMessage,
    };
  }

  // Fallback CORS proxy when direct browser fetch hits CORS restrictions, honoring same timeout & signal
  const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(
    `https://enka.network/api/uid/${cleanUid}`
  )}`;
  const proxyRes = await fetchJsonWithResilience(proxyUrl, {
    timeoutMs,
    maxRetries: 0,
    signal: options.signal,
    feature: 'enka-uid-proxy',
  });

  if (proxyRes.ok) {
    return parseEnkaPayload(proxyRes.data, {
      fetchedAt: new Date().toISOString(),
      source: 'allorigins_proxy',
    });
  }

  if (proxyRes.phase === 'cancelled') {
    return {
      success: false,
      avatarIds: [],
      cancelled: true,
      error: 'UID synchronization was cancelled.',
    };
  }

  return {
    success: false,
    avatarIds: [],
    error: 'Could not connect directly to Enka. You can still select characters manually below!',
  };
}
