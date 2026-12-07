// 主动技能装备槽与连招编排的全局上限。
// 2026-12 由 3 槽扩至 5 槽：所有读写 equippedSkills 的模块统一引用此处，
// 避免再出现散落各处的魔法数字。
export const SKILL_SLOT_COUNT = 5

// 连招编排：一条连招最多收录的技能数（可重复收录同一技能）
export const SKILL_CHAIN_MAX = 5