uniform sampler2D tScene;
uniform int uScale;
uniform float uColorLevels;
uniform float uDither;
uniform float uVignette;

const float bayer4[16] = float[16](
   0.0,  8.0,  2.0, 10.0,
  12.0,  4.0, 14.0,  6.0,
   3.0, 11.0,  1.0,  9.0,
  15.0,  7.0, 13.0,  5.0
);

void main() {
  // Integer upscale: each low-res pixel covers exactly uScale x uScale screen pixels.
  ivec2 pixel = ivec2(gl_FragCoord.xy) / uScale;
  gl_FragColor = texelFetch(tScene, pixel, 0);

  // Before quantizing, so the dither smooths the falloff instead of banding.
  vec2 size = vec2(textureSize(tScene, 0));
  vec2 centered = (vec2(pixel) + 0.5) / size - 0.5;
  centered.x *= size.x / size.y;
  float falloff = smoothstep(1.1, 0.4, length(centered));
  gl_FragColor.rgb *= mix(1.0, falloff, uVignette);

  #include <colorspace_fragment>

  // Quantize in display space so levels are perceptually even.
  float threshold = (bayer4[(pixel.y & 3) * 4 + (pixel.x & 3)] + 0.5) / 16.0 - 0.5;
  float steps = uColorLevels - 1.0;
  vec3 quantized = floor(gl_FragColor.rgb * steps + 0.5 + threshold * uDither) / steps;
  gl_FragColor.rgb = clamp(quantized, 0.0, 1.0);
}
