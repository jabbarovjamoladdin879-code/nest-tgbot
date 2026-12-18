import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

type User = { id: number; name: string; username?: string };

export class Users {
  list: User[] = existsSync('users.json')
    ? JSON.parse(readFileSync('users.json', 'utf8'))
    : [];

  find(id: number) {
    return this.list.find(user => user.id === id);
  }

  save(user: User) {
    const current = this.find(user.id);
    if (current && current.name === user.name && current.username === user.username) return;

    const updated = this.list.filter(item => item.id !== user.id);
    updated.push(user);
    writeFileSync('users.json.tmp', JSON.stringify(updated, null, 2));
    renameSync('users.json.tmp', 'users.json');
    this.list = updated;
  }
}
