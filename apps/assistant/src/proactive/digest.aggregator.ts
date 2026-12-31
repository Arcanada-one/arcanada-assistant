import { Inject, Injectable } from '@nestjs/common';

import { dayUntilNow } from './day-window.js';
import { formatOwnerMessage } from './owner-message.js';
import type { ComposedMessage, ProactiveConfig } from './proactive.types.js';
import { WORK_ITEMS_READER, type IWorkItemsReader } from './work-items.reader.js';

export interface DigestInput {
  runDate: string;
  config: ProactiveConfig;
}

/** The evening message: the day so far, from 00:00 to the minute of the run. */
@Injectable()
export class DigestAggregator {
  constructor(@Inject(WORK_ITEMS_READER) private readonly workItems: IWorkItemsReader) {}

  async compose({ runDate, config }: DigestInput): Promise<ComposedMessage> {
    const window = dayUntilNow(runDate, config.timezone, new Date());
    const numbers = await this.workItems.readDay(window);
    const text = formatOwnerMessage({
      heading: 'Итоги за',
      date: runDate,
      window,
      timeZone: config.timezone,
      numbers,
      projectNames: config.project_names,
    });
    return { text, sections: ['day_numbers'], parseMode: null };
  }
}
