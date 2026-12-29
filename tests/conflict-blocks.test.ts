import {expect,it} from 'vitest';
import {conflictBlocks,resolveBlock} from '../shared/conflict-blocks';

it('preserves surrounding text and line endings when resolving mixed diff3 and two-way conflicts',()=>{
  const text='start\r\n<<<<<<< HEAD\r\na\r\n||||||| base\r\nold\r\n=======\r\nb\r\n>>>>>>> other\r\nunchanged\n<<<<<<< HEAD\n=======\nc\n>>>>>>> end';
  const [one,two]=conflictBlocks(text);
  expect(one).toMatchObject({ours:'a\r\n',base:'old\r\n',theirs:'b\r\n',line:2});
  expect(two).toMatchObject({line:10,ours:'',theirs:'c\n'});
  const edited=resolveBlock(text,two,'theirs');
  expect(resolveBlock(edited,one,'both')).toBe('start\r\na\r\nb\r\nunchanged\nc\n');
  expect(resolveBlock(edited,one,'ours')).toBe('start\r\na\r\nunchanged\nc\n');
});
it('leaves malformed markers and inline source strings to the editor',()=>{
  for(const bad of ['<<<<<<< HEAD\na\n=======\nb','<<<<<<< A\n<<<<<<< B\n=======\n>>>>>>> C','const x="<<<<<<<";','========\n','<<<<<<< HEAD\na\n=======\nb\n=======\n>>>>>>> C'])expect(conflictBlocks(bad)).toEqual([]);
});
