<script setup lang="ts">
interface Props {
  title: string
  value: string | number
  change?: number
  changeLabel?: string
  className?: string
  valueClassName?: string
}

const props = withDefaults(defineProps<Props>(), {
  change: undefined,
  changeLabel: undefined,
  className: '',
  valueClassName: ''
})

const isPositive = props.change !== undefined && props.change > 0
const isNegative = props.change !== undefined && props.change < 0

const trendColor = isPositive
  ? 'text-emerald-700'
  : isNegative
  ? 'text-red-700'
  : 'text-gray-500'
</script>

<template>
  <div :class="['border border-gray-200 bg-white rounded-md p-4', props.className]">
    <p class="text-sm text-gray-600 mb-2">{{ title }}</p>
    <p :class="['text-2xl font-semibold text-gray-900 tabular-nums', props.valueClassName]">
      {{ typeof value === 'number' ? value.toLocaleString() : value }}
    </p>
    <div v-if="change !== undefined" :class="['mt-2 text-xs', trendColor]">
      {{ isPositive ? '▲' : isNegative ? '▼' : '—' }}
      {{ Math.abs(change) }}
      <span v-if="changeLabel" class="text-gray-500 ml-1">{{ changeLabel }}</span>
    </div>
  </div>
</template>