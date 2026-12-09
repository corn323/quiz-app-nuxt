import type { Subject, Tag } from '../../shared/entities'
import type { SqlDatabase } from './database'
import { nowIso, toNumber, toStringOrEmpty } from './database'

export class TaxonomyRepository {
  constructor(private readonly db: SqlDatabase) {}

  list(): { subjects: Subject[]; tags: Tag[] } {
    const subjects = this.db.prepare('SELECT id, name FROM subjects ORDER BY name').all() as unknown as {
      id: number
      name: string
    }[]
    const tags = this.db.prepare('SELECT id, name FROM tags ORDER BY name').all() as unknown as {
      id: number
      name: string
    }[]
    return {
      subjects: subjects.map((row) => ({ id: toNumber(row.id), name: toStringOrEmpty(row.name) })),
      tags: tags.map((row) => ({ id: toNumber(row.id), name: toStringOrEmpty(row.name) })),
    }
  }

  createSubject(name: string): Subject {
    const result = this.db.prepare('INSERT INTO subjects (name, created_at) VALUES (?, ?)').run(name.trim(), nowIso())
    return { id: toNumber(result.lastInsertRowid), name: name.trim() }
  }

  renameSubject(id: number, name: string): Subject {
    this.db.prepare('UPDATE subjects SET name = ? WHERE id = ?').run(name.trim(), id)
    return { id, name: name.trim() }
  }

  deleteSubject(id: number): void {
    this.db.prepare('DELETE FROM subjects WHERE id = ?').run(id)
  }

  createTag(name: string): Tag {
    const result = this.db.prepare('INSERT INTO tags (name, created_at) VALUES (?, ?)').run(name.trim(), nowIso())
    return { id: toNumber(result.lastInsertRowid), name: name.trim() }
  }

  renameTag(id: number, name: string): Tag {
    this.db.prepare('UPDATE tags SET name = ? WHERE id = ?').run(name.trim(), id)
    return { id, name: name.trim() }
  }

  deleteTag(id: number): void {
    this.db.prepare('DELETE FROM tags WHERE id = ?').run(id)
  }
}
