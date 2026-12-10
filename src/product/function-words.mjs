// SPDX-License-Identifier: AGPL-3.0-only
// Short, project-authored usage notes, independent of the lexical source readings.
const rows = [
  ['ADP','according to','Introduces a source, statement, or standard.','引出信息来源、陈述或依据。','According to the timetable, the train leaves at noon.'],
  ['ADP','because of','Introduces the cause of an event or situation.','引出事件或情况的原因。','The match was delayed because of rain.'],
  ['ADP','in front of','Locates something on the forward side of another thing.','表示位于另一事物的正前方。','We waited in front of the library.'],
  ['ADP','out of','Marks movement from inside, origin, or the absence of a supply.','表示从内部离开、来源或某供应已耗尽。','She took the keys out of her bag.'],
  ['ADP','in spite of','Introduces a circumstance that could have prevented the result.','引出原本可能阻碍结果的情况。','They finished the walk in spite of the rain.'],
  ['COMPL','as long as','Introduces a condition or a continuing period.','引出条件或持续的一段时间。','You can stay as long as you like.'],
  ['COMPL','even though','Introduces a circumstance contrary to what the main clause might suggest.','引出与主句结果所暗示情形相反的情况。','We went out even though it was snowing.'],
  ['COMPL','as if','Introduces an apparent or imagined comparison.','引出表象或假想的比较。','It sounded as if someone had knocked.'],
  ['ADP','for','Marks a beneficiary, purpose, duration, reason, price, or destination.','可表示受益者、目的、持续时间、原因、价格或目的地。','I bought a ticket for my sister. We waited for two hours.'],
  ['CONJ','for','Introduces a reason in formal or literary writing.','在正式或文学语体中引出原因。','She closed the window, for the room had grown cold.'],
  ['ADP','of','Relates a part, amount, or quality to a reference point.','把部分、数量或性质与参照对象联系起来。','She opened a box of pencils.'],
  ['ADP','to','Marks a destination, recipient, direction, or limit.','表示目的地、接收者、方向或限度。','Send it to Sam.'],
  ['PART','to','Marks an infinitive before a base verb.','置于动词原形前，标记不定式。','We decided to leave.'],
  ['ADP','in','Locates something within a space, period, or state.','表示位于某个空间或时期内，也可表示状态。','The receipt is in my bag.'],
  ['ADP','on','Can mark contact, a day, or a topic.','可表示表面接触、日期或话题。','The book is on the desk.'],
  ['ADP','at','Locates an event at a point in space or time.','把事件定位在某个地点或时间。','Meet me at the gate at noon.'],
  ['ADP','by','Can mark an agent, means, nearby position, or deadline.','可表示施事、方式、附近的位置或截止时间。','Please reply by Friday.'],
  ['ADP','with','Can mark accompaniment, an instrument, or a characteristic.','可表示陪伴、工具或特征。','She opened it with a key.'],
  ['ADP','without','Indicates absence or an action left undone.','表示没有某物或未采取某动作。','He left without his coat.'],
  ['ADP','from','Marks a source, origin, or starting point.','表示来源或起点。','We walked from the station.'],
  ['ADP','about','Introduces a topic.','引出话题。','They talked about the trip.'],
  ['ADP','as','Introduces a role or capacity.','引出身份或职责。','He works as an editor.'],
  ['ADP','into','Marks movement to the inside or a change of state.','表示进入内部或改变状态。','The water turned into ice.'],
  ['ADP','through','Marks a path within or across something, or a means.','表示穿过内部、贯穿某范围或借助某种手段。','We walked through the tunnel.'],
  ['ADP','before','Places something earlier in time or order.','表示时间较早或次序在前。','Check the address before departure.'],
  ['ADP','after','Places something later in time or order.','表示时间较晚或次序在后。','We met after lunch.'],
  ['ADP','since','Marks the starting point of a continuing time span.','表示持续时间段的起点。','I have lived here since June.'],
  ['ADP','until','Marks the endpoint of a continuing state or action.','表示持续状态或动作的终点。','The library is open until six.'],
  ['CONJ','and','Adds an item or joins equal elements.','补充项目或连接同等成分。','We bought tea and bread.'],
  ['CONJ','but','Introduces a contrast or qualification.','引出对比或限制。','I called, but nobody answered.'],
  ['CONJ','or','Introduces an alternative.','引出另一种选择。','We can meet today or tomorrow.'],
  ['CONJ','nor','Adds a negative alternative.','补充另一个否定选项。','Neither the printer nor the scanner works.'],
  ['CONJ','so','Connects a cause with its result.','连接原因与结果。','It rained, so we stayed inside.'],
  ['CONJ','yet','Connects an unexpected contrast.','引出出乎意料的对比。','It was late, yet everyone stayed.'],
  ['COMPL','because','Introduces a reason.','引出原因。','We left because it was late.'],
  ['COMPL','if','Introduces a condition or an indirect yes–no question.','引出条件或间接的是非问句。','If it rains, we will stay home.'],
  ['COMPL','that','Introduces a clause supplying the content of a statement, thought, or similar expression.','引出说明陈述或想法等内容的从句。','She said that the train was late.'],
  ['COMPL','although','Introduces a concession.','引出让步。','We went out although it was cold.'],
  ['COMPL','though','Introduces a concession.','引出让步。','Though it was dark, we kept walking.'],
  ['COMPL','unless','Introduces a condition that would prevent the stated outcome.','引出会阻止所述结果发生的条件。','We will start at noon unless it rains.'],
  ['COMPL','whether','Introduces an indirect question or alternatives.','引出间接疑问或不同选项。','I asked whether the shop was open.'],
  ['COMPL','since','Introduces a starting time or a reason.','引出起始时间或原因。','Since it was getting late, we left.'],
  ['COMPL','while','Marks simultaneity or introduces a contrast.','表示同时发生或引出对比。','She read while we cooked.'],
  ['COMPL','when','Introduces a clause locating something in time.','用从句确定事情发生的时间。','Call me when you reach home.'],
  ['COMPL','as','Can relate events in time or explain their reason or manner.','可说明事件的时间关系、原因或方式。','As I opened the door, the phone rang.'],
  ['DET','a','Introduces an unspecified member of a class, with a singular count noun.','引出某一类中未特指的单数可数名词。','I saw a bird.'],
  ['DET','an','The indefinite article used before a vowel sound.','元音起始的词前使用的不定冠词。','We waited for an hour.'],
  ['DET','the','Marks a noun phrase with a referent identifiable in context.','表示名词短语所指事物可从语境确定。','Please close the window.'],
  ['DET','each','Considers members of a group individually.','逐一考虑组内成员。','Each student received a copy.'],
  ['DET','every','Covers each member of a group.','涵盖组内每一成员。','Every room has a window.'],
  ['DET','any','Marks an unrestricted choice or an indefinite amount.','表示任意选择或未确定的数量。','Choose any seat.'],
  ['DET','some','Indicates an unspecified amount or subset.','表示未确定的数量或一部分。','We bought some bread.'],
  ['DET','all','Covers every member or the whole amount.','涵盖所有成员或全部数量。','All visitors must sign in.'],
  ['DET','both','Includes the two members of a set.','包括一组中的两个成员。','Both doors are locked.'],
  ['DET','no','Indicates a zero amount or absence.','表示数量为零或没有。','No seats remained.'],
  ['DET','which','Introduces a choice from a set of possibilities.','用于从一组可能项中作选择。','Which train stops here?'],
  ['DET','whose','Asks about the possessor or identifies it in a relative construction.','询问归属者，或在关系结构中表示归属。','Whose coat is this?'],
  ['AUX','be','Forms progressive verb phrases and many passive constructions.','构成进行体和许多被动结构。','They are waiting. The letter was sent.'],
  ['AUX','do','Supports questions, negation, and emphasis with a base verb.','与动词原形搭配，构成疑问、否定或强调。','Do you agree? I do agree.'],
  ['AUX','have','Combines with a past participle to form the perfect.','与过去分词搭配构成完成体。','They have arrived.'],
  ['AUX','can','Expresses ability, permission, or possibility.','表示能力、许可或可能性。','She can swim.'],
  ['AUX','could','Can mark past ability, possibility, or a polite request.','可表示过去的能力、可能性或礼貌请求。','Could you help?'],
  ['AUX','may','Expresses permission or possibility.','表示许可或可能性。','It may rain.'],
  ['AUX','might','Marks possibility or tentativeness.','表示可能性或试探语气。','We might leave early.'],
  ['AUX','must','Expresses obligation or a strong inference.','表示义务或很有把握的推断。','Visitors must sign in.'],
  ['AUX','shall','Can mark formal obligation, an offer, or a suggestion.','可表示正式义务、询问是否愿意或提议。','Shall we start?'],
  ['AUX','should','Expresses advice, expectation, or weaker obligation.','表示建议、预期或较弱的义务。','You should call before leaving.'],
  ['AUX','will','Can mark prediction, intention, or willingness.','可表示预测、意图或意愿。','I will call tomorrow.'],
  ['AUX','would','Can mark a hypothetical result, a polite request, or a past habit.','可表示假设结果、礼貌请求或过去的习惯。','Would you close the door?'],
  ['PART','not','Negates a clause or another expression.','用于否定分句或其他表达。','They are not ready.'],
  ['PART',"n't",'Contracted negative attached to an auxiliary.','附着在助动词上的否定缩写。',"We aren't ready."]
];
const content = new Map();
for (const [pos,lemma,en,zh,example] of rows) {
  if(!content.has(lemma)) content.set(lemma,[]);
  content.get(lemma).push({pos,lemma,description:[en,zh],example,source:'Rêver usage guide'});
}
const auxiliaryForms = Object.fromEntries([
  ['be','am is are was were been being'], ['do','does did'], ['have','has had']
].flatMap(([lemma,forms])=>forms.split(' ').map(form=>[form,lemma])));

export function functionWordUsage(surface) {
  if (/^[A-Z]{2,}$/u.test(surface)) return [];
  const key=surface.toLowerCase();
  const inherited=Object.hasOwn(auxiliaryForms,key) ? content.get(auxiliaryForms[key]).map(row=>({...row,example:null})) : [];
  return [...content.get(key)??[],...inherited];
}
