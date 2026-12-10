<script setup lang="ts">
import StudioWorkspace from './features/studio/StudioWorkspace.vue'
import { TimelineView } from './features/timeline'
</script>

<template>
  <StudioWorkspace>
    <template #activity>
      <TimelineView />
    </template>
  </StudioWorkspace>
</template>
