export const explanationPresets = [
  { id: "meaning", label: "含义", instructions: "默认用简体中文给出选区在原文中的简短词义。" },
  { id: "contextual_meaning", label: "上下文释义", instructions: "默认用简体中文说明选区在这段原文里具体指什么，可以简要解释语境。" },
  { id: "part_of_speech", label: "词性", instructions: "给出选区在原文中的词性，词组可给出其语法功能。" },
  { id: "synonyms", label: "同义词", instructions: "列出适用于当前用法的同义词；没有合适词时返回 null。" },
  { id: "antonyms", label: "反义词", instructions: "列出适用于当前用法的反义词；没有合适词时返回 null。" },
];

export const defaultLookupSettings = {
  presetIds: ["meaning"],
  customFields: [],
  additionalPrompt: "",
};

export const lookupSettingLimits = {
  customFields: 8,
  label: 40,
  instructions: 400,
  additionalPrompt: 2000,
};

export function normalizeLookupSettings(settings) {
  const { presetIds, customFields, additionalPrompt } = settings ?? {};
  const limits = lookupSettingLimits;
  if (!Array.isArray(presetIds) || !Array.isArray(customFields) || typeof additionalPrompt !== "string") {
    throw new Error("查询设置格式无效。");
  }
  if (customFields.length > limits.customFields) {
    throw new Error(`最多可以添加 ${limits.customFields} 个自定义字段。`);
  }
  if (additionalPrompt.trim().length > limits.additionalPrompt) {
    throw new Error(`补充提示词最多 ${limits.additionalPrompt} 个字符。`);
  }

  const presets = explanationPresets.filter(({ id }) => presetIds.includes(id));
  const labels = new Set(["原词", "原句", "原文", ...presets.map(({ label }) => label)]);
  const normalizedFields = customFields.map((field) => {
    const label = typeof field?.label === "string" ? field.label.trim() : "";
    const instructions = typeof field?.instructions === "string" ? field.instructions.trim() : null;
    if (!label || label.length > limits.label) {
      throw new Error(`请填写自定义字段名称，最长 ${limits.label} 个字符。`);
    }
    if (typeof instructions !== "string" || instructions.length > limits.instructions) {
      throw new Error(`每个字段的说明最多 ${limits.instructions} 个字符。`);
    }
    const comparisonLabel = label.normalize("NFKC").toLowerCase();
    if (labels.has(comparisonLabel)) {
      throw new Error(`字段名称「${label}」已使用。`);
    }
    labels.add(comparisonLabel);
    return { label, instructions };
  });

  return {
    presetIds: presets.map(({ id }) => id),
    customFields: normalizedFields,
    additionalPrompt: additionalPrompt.trim(),
  };
}

export function getExplanationFields(settings) {
  const presets = explanationPresets.filter(({ id }) => settings.presetIds.includes(id));
  const custom = settings.customFields.map((field, index) => ({ ...field, id: `custom_${index + 1}` }));
  return [...presets, ...custom];
}
