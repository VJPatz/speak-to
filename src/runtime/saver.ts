import type { SkillId } from '../curriculum.ts'
import { MemorySaver } from '@langchain/langgraph/web'
import { put, type SavedTalk } from './store.ts'

/** LangGraph saves the talk at every step. This keeps the latest copy on disk, so a crash or a closed tab loses nothing. */
export class DeviceSaver extends MemorySaver {
  constructor(saved?: SavedTalk) {
    super()
    if (saved) {
      this.storage = saved.storage
      this.writes = saved.writes
    }
  }
  snapshot(thread: string, skill: SkillId, title: string): SavedTalk {
    return { thread, skill, title, storage: this.storage, writes: this.writes }
  }
  keep(saved: SavedTalk) {
    return put('talk6', saved)
  }
}
