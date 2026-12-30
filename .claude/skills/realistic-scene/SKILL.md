---
name: realistic-scene
description: Turns a working but flat 3D prototype into a realistic scene without changing layout, movement or gameplay. Use when the user wants a game or 3D scene to look realistic, cinematic, AAA or less like a prototype.
---

# Realistic scene

Goal: a stranger who sees one frame for one second should think it is a real game or film, not a demo.

The numbers below come from one finished outdoor daytime scene in Three.js r188 (WebGPU). Treat them as starting points and tune them by looking at screenshots. In another engine, use the feature that does the same job.

## Rules
- Never change layout, movement, timing, collisions or gameplay code.
- One step at a time. After each step take a screenshot from the same camera and the same moment, put it next to the previous one and look at it.
- If a step does not make the picture better, undo it and say so.
- An effect the viewer notices is too strong.
- Never say something works before you have run it and looked at it.

## Step 0: baseline
- Pick 3 fixed views: a wide one, a medium one and one close to the ground.
- Save a screenshot of each and write down the fps.
- List the 5 things that look most fake. Fix the worst first inside each step.

## Step 1: one sun
- One directional light. For drama put it in front of the camera and low: about 20 degrees above the horizon, 15 to 20 degrees off to one side.
- Slightly warm colour, about (1.0, 0.85, 0.66). Long shadows, a bright rim on every edge.
- Remove every extra fill light. Fill comes from the sky in step 2.

## Step 2: sky, ambient light and fog from one source
- Physical atmosphere (Rayleigh and Mie scattering) plus soft clouds, rendered once into a high dynamic range texture.
- Take the ambient light and the fog colour from this same texture. Do not pick them by hand.
- Fog colour: a blurred sample near the horizon in the view direction, so it gets brighter towards the sun. Keep it thin, only the far distance should fade.

## Step 3: shadows that touch the ground
- 4 shadow cascades (CSMShadowNode). Split distances that worked for a view about 400 m deep: 7 m, 28 m, 110 m, 420 m. Scale them to your scene. 2048 map each.
- Add ambient occlusion (GTAONode), radius about 0.55 m, so everything that touches the ground really sits on it.
- Weaken the occlusion on very bright pixels, otherwise sunlit areas look dirty.
- Dust, smoke and other transparent effects must not write into the normal buffer. If they do, the occlusion flickers.

## Step 4: reflections of the real scene
- Reflect the scene itself, not a stock HDRI. Render a 256 px cube map from a point just in front of the camera, blur it by roughness (PMREMGenerator) and use it as the environment.
- Refresh it every 2nd frame. Hide the player and nearby moving objects from it.
- Turn the sun disc off while rendering the cube map, or you get white sparkles.

## Step 5: no flat colour anywhere
Every surface needs three things: colour variation, roughness variation and small surface relief. Use only the lines that fit this scene.
- Ground (soil, grass, sand, stone, road, floor): dry ground has a roughness of about 0.8, a little smoother where it is worn. Add cracks, stains, small stones, patches and marks of use.
- Walls and rock: a real material pattern, vertical dirt streaks, colour that shifts slightly from one piece to the next.
- Plants: a slightly different green for each plant, light shining through thin leaves, a little wind.
- Windows and glass: never flat black. Fake a room with depth behind the glass (interior mapping, 3 to 5 m deep), plus a reflection that gets stronger at low angles.
- Metal and painted surfaces: roughness about 0.4, for glossy paint a clearcoat of roughness 0.05 on top. Dust and wear near the bottom and on the edges.
- Cloth: roughness about 0.9, with folds and seams.
- Never let two identical objects stand side by side.

## Step 6: models
- Do not build characters or detailed objects out of boxes in code. Ask the user for models, and ask before you download anything.
- Check the scale of every model against a person of 1.75 m.
- Give each model the material treatment of step 5, or it looks pasted into the scene.
- Moving parts must react to what the object is doing.

## Step 7: camera
- Field of view grows with speed, for example from 58 to 71 degrees.
- Tiny shake, 3 to 5 mm, that grows with speed. A slight roll into turns.
- The camera never passes through an object.
- If the camera belongs to the gameplay, show the change to the user first.

## Step 8: colour and lens
- ACES tone mapping, exposure set on the brightest sunlit surface so that it does not burn out.
- Bloom about 4 percent, grain about 1 percent, soft vignette, shadows slightly cool, highlights slightly warm.

## Step 9: only when recording video
- Render 16 sub-frames per frame over half of the frame time (180 degree shutter) and average them. This gives real motion blur, clean edges and soft shadows at once.
- Shift the camera by less than a pixel and the sun by a tiny angle in each sub-frame.
- Limit extremely bright pixels before averaging, or they leave jagged dots.
- Render a few throwaway frames before the first real one, so shadows, reflections and the video encoder have settled.

## Step 10: criticise your own work
- Play the scene and save one frame every half second. Look at each one at full size, then at phone size.
- Look for: objects without a shadow, sliding feet, floating objects, things cutting into each other, repeating textures, flickering edges, surfaces that look like plastic, models that look like toys.
- Write down the 5 worst, fix them, capture again. At least 5 rounds.

## Speed
- Measure fps after every step, not only at the end.
- If it is too slow, cut in this order: occlusion at half resolution with 8 samples, shadow maps at 1536, cube map every 4th frame, fewer shadow cascades. Leave the sun, the sky and the materials alone, they carry most of the look.
- Step 9 is for video only. Never run it in a live game.

## Report at the end
Before and after screenshots of the 3 views, fps before and after, and what still looks fake.
