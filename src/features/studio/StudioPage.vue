<script setup lang="ts">
import StudioWorkspace from './StudioWorkspace.vue'
import { TimelineView } from '../timeline'
</script>

<template>
  <StudioWorkspace>
    <template #activity="{ query }">
      <TimelineView :history-query="query" />
    </template>
  </StudioWorkspace>
</template>
