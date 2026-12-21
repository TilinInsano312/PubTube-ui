<script setup lang="ts">
import StudioWorkspace from './StudioWorkspace.vue'
import { TimelineView } from '../timeline'
</script>

<template>
  <StudioWorkspace>
    <template #activity="{ query, active }">
      <TimelineView :active="active" :history-query="query" />
    </template>
  </StudioWorkspace>
</template>
