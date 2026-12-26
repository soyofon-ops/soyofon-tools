import type { JobData } from '../types';
import { astrologian } from './astrologian';
import { bard } from './bard';
import { blackmage } from './blackmage';
import { dancer } from './dancer';
import { darkknight } from './darkknight';
import { dragoon } from './dragoon';
import { gunbreaker } from './gunbreaker';
import { machinist } from './machinist';
import { monk } from './monk';
import { ninja } from './ninja';
import { paladin } from './paladin';
import { pictomancer } from './pictomancer';
import { reaper } from './reaper';
import { redmage } from './redmage';
import { sage } from './sage';
import { samurai } from './samurai';
import { scholar } from './scholar';
import { summoner } from './summoner';
import { viper } from './viper';
import { warrior } from './warrior';
import { whitemage } from './whitemage';

export const JOBS: Record<string, JobData> = { paladin, warrior, darkknight, gunbreaker, whitemage, scholar, astrologian, sage, monk, dragoon, ninja, samurai, reaper, viper, bard, machinist, dancer, blackmage, summoner, redmage, pictomancer };

/** Every combat job, for the list. 青魔道士 has no data. */
export const ROLES: { role: string; jobs: { id: string; name: string }[] }[] = [
  { role: '防護', jobs: [['paladin', '騎士'], ['warrior', '戰士'], ['darkknight', '暗黑騎士'], ['gunbreaker', '絕槍戰士']] },
  { role: '治療', jobs: [['whitemage', '白魔道士'], ['scholar', '學者'], ['astrologian', '占星術師'], ['sage', '賢者']] },
  { role: '近戰', jobs: [['monk', '武僧'], ['dragoon', '龍騎士'], ['ninja', '忍者'], ['samurai', '武士'], ['reaper', '奪魂者'], ['viper', '毒蛇劍士']] },
  { role: '遠程物理', jobs: [['bard', '吟遊詩人'], ['machinist', '機工士'], ['dancer', '舞者']] },
  { role: '遠程魔法', jobs: [['blackmage', '黑魔道士'], ['summoner', '召喚士'], ['redmage', '赤魔道士'], ['pictomancer', '繪靈法師'], ['bluemage', '青魔道士']] },
].map((r) => ({ role: r.role, jobs: r.jobs.map(([id, name]) => ({ id: id!, name: name! })) }));
