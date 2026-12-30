/** A made-up Codex CLI rollout, in the shape Codex writes. No real session. */
const t = (s: number) => `2026-12-30T06:00:${String(s).padStart(2, '0')}.000Z`;
const line = (s: number, type: string, payload: object) => JSON.stringify({ timestamp: t(s), type, payload });

export const codexLines: readonly string[] = [
  line(0, 'session_meta', { id: '0199aaaa-bbbb-7ccc-8ddd-eeeeffff0000', timestamp: t(0), cwd: '/Users/sam/code/forgeville', originator: 'codex_cli_rs', cli_version: '0.80.0', instructions: 'SYSTEM TEXT', git: { commit_hash: 'abc', branch: 'board-fix', repository_url: 'git@github.com:ragzest/ForgeVille.git' } }),
  line(1, 'response_item', { type: 'message', role: 'user', content: [{ type: 'input_text', text: '<environment_context>\n  <cwd>/Users/sam/code/forgeville</cwd>\n</environment_context>' }] }),
  line(1, 'response_item', { type: 'message', role: 'user', content: [{ type: 'input_text', text: '# AGENTS.md instructions for /Users/sam/code/forgeville\n\nPRIVATE INSTRUCTIONS' }] }),
  line(2, 'turn_context', { cwd: '/Users/sam/code/forgeville', approval_policy: 'on-request', model: 'gpt-5.2-codex' }),
  line(2, 'response_item', { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Make the board columns wrap. DB url postgres://me:pa55@db/x' }] }),
  line(2, 'event_msg', { type: 'user_message', message: 'Make the board columns wrap.' }),
  line(3, 'response_item', { type: 'reasoning', summary: [{ type: 'summary_text', text: 'PRIVATE' }], encrypted_content: 'xyz' }),
  line(4, 'response_item', { type: 'function_call', name: 'shell', arguments: JSON.stringify({ command: ['bash', '-lc', 'rg -n "columns" src/world/board'], workdir: '/Users/sam/code/forgeville' }), call_id: 'call_1' }),
  line(5, 'response_item', { type: 'function_call_output', call_id: 'call_1', output: JSON.stringify({ output: 'src/world/board/x.ts:1: SECRET', metadata: { exit_code: 0, duration_seconds: 0.1 } }) }),
  line(6, 'response_item', { type: 'custom_tool_call', name: 'apply_patch', call_id: 'call_2', input: '*** Begin Patch\n*** Update File: src/world/board/paintWhiteboard.ts\n@@\n-OLD\n+NEW\n*** Add File: src/world/board/wrap.ts\n+NEW FILE\n*** End Patch' }),
  line(7, 'response_item', { type: 'custom_tool_call_output', call_id: 'call_2', output: 'Success. Updated the following files:\nM src/world/board/paintWhiteboard.ts' }),
  line(8, 'response_item', { type: 'function_call', name: 'shell', arguments: JSON.stringify({ command: ['bash', '-lc', 'npm run typecheck'] }), call_id: 'call_3' }),
  line(9, 'response_item', { type: 'function_call_output', call_id: 'call_3', output: JSON.stringify({ output: 'error TS2322 SECRET', metadata: { exit_code: 2 } }) }),
  line(10, 'response_item', { type: 'function_call', name: 'update_plan', arguments: JSON.stringify({ plan: [{ step: 'a', status: 'completed' }, { step: 'b', status: 'pending' }, { step: 'c', status: 'pending' }] }), call_id: 'call_4' }),
  line(11, 'response_item', { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Columns now wrap. Typecheck needs one more fix.' }] }),
  line(11, 'event_msg', { type: 'agent_message', message: 'Columns now wrap. Typecheck needs one more fix.' }),
  line(12, 'event_msg', { type: 'turn_aborted', reason: 'interrupted' }),
];
