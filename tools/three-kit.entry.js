// 只把用得到的部分打包成 vendor/three-kit.js（tools/build.mjs 會跑）
export {
  WebGLRenderer, WebGLRenderTarget, Scene, PerspectiveCamera, OrthographicCamera, Object3D, Group, Mesh, SkinnedMesh, InstancedMesh, Bone, Skeleton, Points,
  BufferGeometry, BufferAttribute, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Uint16BufferAttribute,
  BoxGeometry, SphereGeometry, CylinderGeometry, CapsuleGeometry, ConeGeometry, PlaneGeometry, CircleGeometry, RingGeometry, TorusGeometry, LatheGeometry, TubeGeometry, ShapeGeometry, ExtrudeGeometry, IcosahedronGeometry, OctahedronGeometry, TetrahedronGeometry, DodecahedronGeometry,
  Shape, Path, Curve, CurvePath, LineCurve3, CatmullRomCurve3, QuadraticBezierCurve3, CubicBezierCurve3, Line, LineSegments, LineBasicMaterial, Sphere, Ray, Line3, Triangle, Spherical, Vector2, Vector3, Vector4, Matrix3, Matrix4, Quaternion, Euler, Color, Box3, MathUtils, Plane,
  MeshStandardMaterial, MeshPhysicalMaterial, MeshBasicMaterial, MeshLambertMaterial, ShaderMaterial, RawShaderMaterial, PointsMaterial, MeshDepthMaterial,
  DirectionalLight, HemisphereLight, PointLight, SpotLight, AmbientLight, PMREMGenerator, CanvasTexture, DataTexture, Texture, DepthTexture, FogExp2, Fog,
  HalfFloatType, FloatType, UnsignedByteType, UnsignedIntType, UnsignedInt248Type, DepthFormat, DepthStencilFormat, RGBAFormat, RedFormat, RGFormat, LinearFilter, NearestFilter, LinearMipmapLinearFilter, ClampToEdgeWrapping, RepeatWrapping,
  SRGBColorSpace, LinearSRGBColorSpace, NoToneMapping, NoColorSpace, PCFShadowMap, VSMShadowMap, NoBlending, NormalBlending, AdditiveBlending, CustomBlending, DoubleSide, BackSide, FrontSide, DynamicDrawUsage, UniformsUtils, ShaderChunk, REVISION, GLSL3,
} from 'three';
export { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
export { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
