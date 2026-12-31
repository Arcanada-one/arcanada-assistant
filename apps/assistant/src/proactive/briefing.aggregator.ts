import { Inject, Injectable } from '@nestjs/common';

import { shiftDate, wholeDay } from './day-window.js';
import { formatOwnerMessage } from './owner-message.js';
import type { ComposedMessage, ProactiveConfig } from './proactive.types.js';
import { WORK_ITEMS_READER, type IWorkItemsReader } from './work-items.reader.js';

export interface BriefingInput {
  runDate: string;
  config: ProactiveConfig;
}

/** The morning message: the whole previous day, 00:00 to 24:00. */
@Injectable()
export class BriefingAggregator {
  constructor(@Inject(WORK_ITEMS_READER) private readonly workItems: IWorkItemsReader) {}

  async compose({ runDate, config }: BriefingInput): Promise<ComposedMessage> {
    const date = shiftDate(runDate, -1);
    const window = wholeDay(date, config.timezone);
    const numbers = await this.workItems.readDay(window);
    const text = formatOwnerMessage({
      heading: 'Доброе утро. Итоги за вчера,',
      date,
      window,
      timeZone: config.timezone,
      numbers,
      projectNames: config.project_names,
    });
    return { text, sections: ['day_numbers'], parseMode: null };
  }
}
