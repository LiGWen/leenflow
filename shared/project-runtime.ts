export type RunProfile={id:string;label:string;kind:'build'|'run'|'test'|'install';executable:string;args:string[]};
export type ProjectProfiles={types:string[];profiles:RunProfile[];notes:string[]};
export type ProjectRuntimeAPI={profiles(tree:string):Promise<ProjectProfiles|null>};
export function detectProfiles(names:string[],scripts:unknown={}):ProjectProfiles{
  const files=new Set(names);const types:string[]=[];const profiles:RunProfile[]=[];const notes:string[]=[];
  const add=(id:string,label:string,kind:RunProfile['kind'],executable:string,...args:string[])=>profiles.push({id,label,kind,executable,args});
  if(files.has('package.json')){
    types.push('Node.js / JavaScript / TypeScript');
    const manager=files.has('pnpm-lock.yaml')?'pnpm':files.has('yarn.lock')?'yarn':'npm';
    add('node-install',`${manager} install`,'install',manager,'install');
    if(scripts&&typeof scripts==='object'&&!Array.isArray(scripts))for(const [name,body] of Object.entries(scripts).slice(0,80)){
      if(!/^[a-zA-Z0-9:_-]{1,80}$/.test(name)||typeof body!=='string')continue;
      const kind=/test|check|lint/i.test(name)?'test':/build|compile/i.test(name)?'build':'run';
      add(`script-${name}`,`${manager} run ${name}`,kind,manager,'run',name);
    }
    notes.push('Package scripts and install hooks execute project code. Review package.json before running.');
  }
  if(files.has('pom.xml')){types.push('Java / Maven');add('maven-build','Maven package','build','mvn','package');add('maven-test','Maven test','test','mvn','test');add('maven-run','Spring Boot run (requires plugin)','run','mvn','spring-boot:run')}
  if(files.has('build.gradle')||files.has('build.gradle.kts')){types.push('Java / Gradle');add('gradle-build','Gradle build','build','gradle','build');add('gradle-test','Gradle test','test','gradle','test');add('gradle-run','Gradle run (requires application plugin)','run','gradle','run')}
  if(files.has('requirements.txt')||files.has('pyproject.toml')||names.some(n=>n.endsWith('.py'))){types.push('Python');if(files.has('requirements.txt'))add('python-install','pip install requirements','install','python','-m','pip','install','-r','requirements.txt');add('python-test','pytest (requires pytest)','test','python','-m','pytest');for(const f of ['main.py','app.py','manage.py'])if(files.has(f))add(`py-${f}`,`Python ${f}`,'run','python',f,...(f==='manage.py'?['runserver']:[]));notes.push('Use python3 on systems without python; virtual environments must be activated or selected manually.')}
  if(files.has('go.mod')){types.push('Go');add('go-build','Go build','build','go','build','./...');add('go-test','Go test','test','go','test','./...');add('go-run','Go run','run','go','run','.')}
  if(files.has('Cargo.toml')){types.push('Rust');add('rust-build','Cargo build','build','cargo','build');add('rust-test','Cargo test','test','cargo','test');add('rust-run','Cargo run','run','cargo','run')}
  if(names.some(n=>/\.(?:csproj|fsproj|sln)$/.test(n))){types.push('.NET');add('dotnet-build','.NET build','build','dotnet','build');add('dotnet-test','.NET test','test','dotnet','test');add('dotnet-run','.NET run','run','dotnet','run')}
  if(files.has('CMakeLists.txt')){types.push('C / C++ / CMake');add('cmake-config','CMake configure','build','cmake','-S','.','-B','build');add('cmake-build','CMake build (configure first)','build','cmake','--build','build');add('cmake-test','CTest (build first)','test','ctest','--test-dir','build')}
  if(files.has('composer.json')){types.push('PHP / Composer');add('php-install','Composer install','install','composer','install');if(files.has('artisan'))add('laravel-run','Laravel serve','run','php','artisan','serve')}
  if(files.has('shopify.theme.toml')){types.push('Shopify Theme');add('shopify-check','Shopify theme check','test','shopify','theme','check');add('shopify-dev','Shopify theme dev (login required)','run','shopify','theme','dev')}
  for(const name of names.slice(0,200))if(/^[a-zA-Z_$][\w$]*\.java$/.test(name)&&!files.has('pom.xml')&&!files.has('build.gradle')&&!files.has('build.gradle.kts')){add(`javac-${name}`,`Compile ${name}`,'build','javac',name);add(`java-${name}`,`Run ${name} (default package)`,'run','java','-cp','.',name.slice(0,-5));if(!types.includes('Java'))types.push('Java')}
  if(!types.length)notes.push('No supported root manifest found. Use the command panel for custom builds or open a nested project folder.');
  return {types,profiles:profiles.slice(0,100),notes};
}
export function profileCommand(profile:RunProfile,shell:string){
  const tokens=[profile.executable,...profile.args];
  if(tokens.some(t=>typeof t!=='string'||/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(t)||t.length>300))throw Error('Invalid run profile');
  if(shell==='CMD'){if(tokens.some(t=>/["%!^&|<>()]/.test(t)))throw Error('Unsupported CMD argument');return tokens.map(t=>`"${t}"`).join(' ')}
  const quote=(s:string)=>`'${s.replace(/'/g,shell==='PowerShell'?"''":"'\\''")}'`;
  return (shell==='PowerShell'?'& ':'')+tokens.map(quote).join(' ');
}
