# 战场与人物动作参考

## 本版采用

- **斜侧视演武场**：参考[《重返未来：1999》官方演示](https://www.youtube.com/@reverse1999)的侧视舞台和《暗黑地牢》的固定阵位。演武场负责看角色和落点；圆徽对决负责看血环和战况。两者共用一份真实战斗事件。只借鉴构图，不使用商业游戏的素材。
- **杂兵阵与首领不同节奏**：三杂兵有前卫、侧袭和后阵，保留独立血量、受击和行动；侧袭在未被嘲讽吸引时优先找血量比例最低的目标。首领独占一侧，有蓄势和重击预告，半血后动作周期缩短。参考 [Wesnoth](https://github.com/wesnoth/wesnoth) 的兵种分工与 [《杀戮尖塔》敌方意图](https://arstechnica.com/video/watch/war-stories-slay-the-spire-war-stories)的可读性。Wesnoth 以 GPL 为主，未复制源码或素材。开源 [Godot Open RPG](https://github.com/gdquest-demos/godot-open-rpg) 提供经典回合战斗结构参考，代码 MIT，美术不能按代码许可证一概复用。
- **动作分段**：沈照雪「回锋」用原画作参考补做独立姿势，再抠成三张透明 WebP，沿同一足底锚点切换。出剑弧和回手弧由真实目标的位置决定；伤害在斩击一拍出现。当前动作图只对应元婴外观，出窍解锁技能后可使用元婴外观观看；其他皮肤仍有真实剑光，不替换成错服装的姿势。低特效或系统减少动态时省略动作序列。

## 可用工具与素材

| 来源 | 可以借用什么 | 许可与本版状态 |
| --- | --- | --- |
| [Effekseer 样例](https://effekseer.github.io/en/contribute.html) | 借鉴蓄势、冲击和余波；需要时可选少量特效 | 工具 MIT；样例网站注明绝大多数为 CC0，使用前仍需核对单件。本版未导入样例。 |
| [PixiJS Mesh](https://pixijs.com/8.x/guides/components/scene-objects/mesh) / [ParticleContainer](https://pixijs.com/8.x/guides/components/scene-objects/particle-container) | 可用现有 PixiJS 依赖承载拆层网格和粒子；仅有整图时网格适合头发、衣袖等小幅变形 | MIT；这次回锋原型用透明图与 SVG，不另加运行时。 |
| [Kenney Impact Sounds](https://kenney.nl/assets/impact-sounds) | 可试听并挑选金属、布料等拟音；可和技能声分层 | CC0；本版保留现有合成音效。 |
| [Godot 2D Skeleton](https://docs.godotengine.org/en/stable/tutorials/animation/2d_skeletons.html) / [Spine](https://esotericsoftware.com/spine-runtimes-license) | 拆分上臂、前臂、手、剑鞘，补画遮挡后绑定；适合完整转腕、接剑与入鞘。Godot 文档用作制作参考，网页可沿用 PixiJS；商业 Spine 也可以候选 | Spine 编辑器和运行时采用单独许可，未引入。 |

适合继续扩展的做法是：五人各做一套可辨识的职业动作（御剑、结印、引药、架盾、布阵），同骨架的皮肤再做换装；披挂或武器轮廓变化大的皮肤另外调整遮挡和手部。普通攻击短促，只有招牌招式或首领阶段切换用更长的镜头。
