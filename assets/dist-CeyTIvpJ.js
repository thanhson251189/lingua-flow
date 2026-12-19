import{_ as Lt}from"./reader-BnEXw6aT.js";import"./react-iatO0Ots.js";import"./supabase-3foh8mx_.js";import"./icons-CZb7BwK-.js";var Ne=Object.defineProperty,it=(n,e)=>{let t={};for(var r in n)Ne(t,r,{get:n[r],enumerable:!0});return Ne(t,Symbol.toStringTag,{value:"Module"}),t},Wt=it({Dialect:()=>at,Language:()=>Mn,Lint:()=>mn,Linter:()=>we,OrganizedGroup:()=>ne,Span:()=>ee,Suggestion:()=>Vn,SuggestionKind:()=>Tt,default:()=>gt,get_default_lint_config:()=>Et,get_default_lint_config_as_json:()=>Ot,initSync:()=>Ut,setup:()=>Mt,to_title_case:()=>Ft}),at=Object.freeze({American:0,0:"American",British:1,1:"British",Australian:2,2:"Australian",Canadian:3,3:"Canadian",Indian:4,4:"Indian"}),Mn=Object.freeze({Plain:0,0:"Plain",Markdown:1,1:"Markdown",Typst:2,2:"Typst"}),mn=class Gn{static __wrap(e){const t=Object.create(Gn.prototype);return t.__wbg_ptr=e,De.register(t,t.__wbg_ptr,t),t}static __unwrap(e){return e instanceof Gn?e.__destroy_into_raw():0}__destroy_into_raw(){const e=this.__wbg_ptr;return this.__wbg_ptr=0,De.unregister(this),e}free(){const e=this.__destroy_into_raw();s.__wbg_lint_free(e,0)}static from_json(e){const t=O(e,s.__wbindgen_malloc,s.__wbindgen_realloc),r=s.lint_from_json(t,h);if(r[2])throw rn(r[1]);return Gn.__wrap(r[0])}get_problem_text(){let e,t;try{const r=s.lint_get_problem_text(this.__wbg_ptr);return e=r[0],t=r[1],b(r[0],r[1])}finally{s.__wbindgen_free(e,t,1)}}lint_kind(){let e,t;try{const r=s.lint_lint_kind(this.__wbg_ptr);return e=r[0],t=r[1],b(r[0],r[1])}finally{s.__wbindgen_free(e,t,1)}}lint_kind_pretty(){let e,t;try{const r=s.lint_lint_kind_pretty(this.__wbg_ptr);return e=r[0],t=r[1],b(r[0],r[1])}finally{s.__wbindgen_free(e,t,1)}}message(){let e,t;try{const r=s.lint_message(this.__wbg_ptr);return e=r[0],t=r[1],b(r[0],r[1])}finally{s.__wbindgen_free(e,t,1)}}message_html(){let e,t;try{const r=s.lint_message_html(this.__wbg_ptr);return e=r[0],t=r[1],b(r[0],r[1])}finally{s.__wbindgen_free(e,t,1)}}span(){const e=s.lint_span(this.__wbg_ptr);return ee.__wrap(e)}suggestion_count(){return s.lint_suggestion_count(this.__wbg_ptr)>>>0}suggestions(){const e=s.lint_suggestions(this.__wbg_ptr);var t=Nn(e[0],e[1]);return s.__wbindgen_free(e[0],e[1]*4,4),t}to_json(){let e,t;try{const r=s.lint_to_json(this.__wbg_ptr);return e=r[0],t=r[1],b(r[0],r[1])}finally{s.__wbindgen_free(e,t,1)}}};Symbol.dispose&&(mn.prototype[Symbol.dispose]=mn.prototype.free);var we=class me{static __wrap(e){const t=Object.create(me.prototype);return t.__wbg_ptr=e,Ce.register(t,t.__wbg_ptr,t),t}__destroy_into_raw(){const e=this.__wbg_ptr;return this.__wbg_ptr=0,Ce.unregister(this),e}free(){const e=this.__destroy_into_raw();s.__wbg_linter_free(e,0)}apply_suggestion(e,t,r){let i,a;try{const c=O(e,s.__wbindgen_malloc,s.__wbindgen_realloc),u=h;se(t,mn),se(r,Vn);const f=s.linter_apply_suggestion(this.__wbg_ptr,c,u,t.__wbg_ptr,r.__wbg_ptr);var o=f[0],l=f[1];if(f[3])throw o=0,l=0,rn(f[2]);return i=o,a=l,b(o,l)}finally{s.__wbindgen_free(i,a,1)}}clear_ignored_lints(){s.linter_clear_ignored_lints(this.__wbg_ptr)}clear_words(){s.linter_clear_words(this.__wbg_ptr)}context_hash(e,t){const r=O(e,s.__wbindgen_malloc,s.__wbindgen_realloc),i=h;se(t,mn);const a=s.linter_context_hash(this.__wbg_ptr,r,i,t.__wbg_ptr);return BigInt.asUintN(64,a)}export_ignored_lints(){let e,t;try{const r=s.linter_export_ignored_lints(this.__wbg_ptr);return e=r[0],t=r[1],b(r[0],r[1])}finally{s.__wbindgen_free(e,t,1)}}export_words(){const e=s.linter_export_words(this.__wbg_ptr);var t=Nn(e[0],e[1]);return s.__wbindgen_free(e[0],e[1]*4,4),t}generate_stats_file(){let e,t;try{const r=s.linter_generate_stats_file(this.__wbg_ptr);return e=r[0],t=r[1],b(r[0],r[1])}finally{s.__wbindgen_free(e,t,1)}}get_dialect(){return s.linter_get_dialect(this.__wbg_ptr)}get_lint_config_as_json(){let e,t;try{const r=s.linter_get_lint_config_as_json(this.__wbg_ptr);return e=r[0],t=r[1],b(r[0],r[1])}finally{s.__wbindgen_free(e,t,1)}}get_lint_config_as_object(){return s.linter_get_lint_config_as_object(this.__wbg_ptr)}get_lint_descriptions_as_json(){let e,t;try{const r=s.linter_get_lint_descriptions_as_json(this.__wbg_ptr);return e=r[0],t=r[1],b(r[0],r[1])}finally{s.__wbindgen_free(e,t,1)}}get_lint_descriptions_as_object(){return s.linter_get_lint_descriptions_as_object(this.__wbg_ptr)}get_lint_descriptions_html_as_json(){let e,t;try{const r=s.linter_get_lint_descriptions_html_as_json(this.__wbg_ptr);return e=r[0],t=r[1],b(r[0],r[1])}finally{s.__wbindgen_free(e,t,1)}}get_lint_descriptions_html_as_object(){return s.linter_get_lint_descriptions_html_as_object(this.__wbg_ptr)}get_structured_lint_config_as_json(){let e,t;try{const r=s.linter_get_structured_lint_config_as_json(this.__wbg_ptr);return e=r[0],t=r[1],b(r[0],r[1])}finally{s.__wbindgen_free(e,t,1)}}get_structured_lint_config_as_object(){return s.linter_get_structured_lint_config_as_object(this.__wbg_ptr)}ignore_hashes(e){const t=kt(e,s.__wbindgen_malloc),r=h;s.linter_ignore_hashes(this.__wbg_ptr,t,r)}ignore_lints(e,t){const r=O(e,s.__wbindgen_malloc,s.__wbindgen_realloc),i=h,a=he(t,s.__wbindgen_malloc),o=h;s.linter_ignore_lints(this.__wbg_ptr,r,i,a,o)}import_ignored_lints(e){const t=O(e,s.__wbindgen_malloc,s.__wbindgen_realloc),r=h,i=s.linter_import_ignored_lints(this.__wbg_ptr,t,r);if(i[1])throw rn(i[0])}import_stats_file(e){const t=O(e,s.__wbindgen_malloc,s.__wbindgen_realloc),r=h,i=s.linter_import_stats_file(this.__wbg_ptr,t,r);if(i[1])throw rn(i[0])}import_weirpack(e){const t=Rt(e,s.__wbindgen_malloc),r=h,i=s.linter_import_weirpack(this.__wbg_ptr,t,r);if(i[2])throw rn(i[1]);return rn(i[0])}import_words(e){const t=he(e,s.__wbindgen_malloc),r=h;s.linter_import_words(this.__wbg_ptr,t,r)}is_likely_english(e){const t=O(e,s.__wbindgen_malloc,s.__wbindgen_realloc),r=h;return s.linter_is_likely_english(this.__wbg_ptr,t,r)!==0}isolate_english(e){let t,r;try{const i=O(e,s.__wbindgen_malloc,s.__wbindgen_realloc),a=h,o=s.linter_isolate_english(this.__wbg_ptr,i,a);return t=o[0],r=o[1],b(o[0],o[1])}finally{s.__wbindgen_free(t,r,1)}}lint(e,t,r,i,a,o){const l=O(e,s.__wbindgen_malloc,s.__wbindgen_realloc),c=h;var u=sn(i)?0:O(i,s.__wbindgen_malloc,s.__wbindgen_realloc),f=h;const g=s.linter_lint(this.__wbg_ptr,l,c,t,r,u,f,a,o);var d=Nn(g[0],g[1]);return s.__wbindgen_free(g[0],g[1]*4,4),d}static new(e){const t=s.linter_new(e);return me.__wrap(t)}organized_lints(e,t,r,i,a,o){const l=O(e,s.__wbindgen_malloc,s.__wbindgen_realloc),c=h;var u=sn(i)?0:O(i,s.__wbindgen_malloc,s.__wbindgen_realloc),f=h;const g=s.linter_organized_lints(this.__wbg_ptr,l,c,t,r,u,f,a,o);var d=Nn(g[0],g[1]);return s.__wbindgen_free(g[0],g[1]*4,4),d}set_lint_config_from_json(e){const t=O(e,s.__wbindgen_malloc,s.__wbindgen_realloc),r=h,i=s.linter_set_lint_config_from_json(this.__wbg_ptr,t,r);if(i[1])throw rn(i[0])}set_lint_config_from_object(e){const t=s.linter_set_lint_config_from_object(this.__wbg_ptr,e);if(t[1])throw rn(t[0])}summarize_stats(e,t){return s.linter_summarize_stats(this.__wbg_ptr,!sn(e),sn(e)?BigInt(0):e,!sn(t),sn(t)?BigInt(0):t)}};Symbol.dispose&&(we.prototype[Symbol.dispose]=we.prototype.free);var ne=class st{static __wrap(e){const t=Object.create(st.prototype);return t.__wbg_ptr=e,Ue.register(t,t.__wbg_ptr,t),t}__destroy_into_raw(){const e=this.__wbg_ptr;return this.__wbg_ptr=0,Ue.unregister(this),e}free(){const e=this.__destroy_into_raw();s.__wbg_organizedgroup_free(e,0)}get group(){let e,t;try{const r=s.__wbg_get_organizedgroup_group(this.__wbg_ptr);return e=r[0],t=r[1],b(r[0],r[1])}finally{s.__wbindgen_free(e,t,1)}}get lints(){const e=s.__wbg_get_organizedgroup_lints(this.__wbg_ptr);var t=Nn(e[0],e[1]);return s.__wbindgen_free(e[0],e[1]*4,4),t}set group(e){const t=O(e,s.__wbindgen_malloc,s.__wbindgen_realloc),r=h;s.__wbg_set_organizedgroup_group(this.__wbg_ptr,t,r)}set lints(e){const t=he(e,s.__wbindgen_malloc),r=h;s.__wbg_set_organizedgroup_lints(this.__wbg_ptr,t,r)}};Symbol.dispose&&(ne.prototype[Symbol.dispose]=ne.prototype.free);var ee=class qn{static __wrap(e){const t=Object.create(qn.prototype);return t.__wbg_ptr=e,Ve.register(t,t.__wbg_ptr,t),t}__destroy_into_raw(){const e=this.__wbg_ptr;return this.__wbg_ptr=0,Ve.unregister(this),e}free(){const e=this.__destroy_into_raw();s.__wbg_span_free(e,0)}get end(){return s.__wbg_get_span_end(this.__wbg_ptr)>>>0}get start(){return s.__wbg_get_span_start(this.__wbg_ptr)>>>0}set end(e){s.__wbg_set_span_end(this.__wbg_ptr,e)}set start(e){s.__wbg_set_span_start(this.__wbg_ptr,e)}static from_json(e){const t=O(e,s.__wbindgen_malloc,s.__wbindgen_realloc),r=s.span_from_json(t,h);if(r[2])throw rn(r[1]);return qn.__wrap(r[0])}is_empty(){return s.span_is_empty(this.__wbg_ptr)!==0}len(){return s.span_len(this.__wbg_ptr)>>>0}static new(e,t){const r=s.span_new(e,t);return qn.__wrap(r)}to_json(){let e,t;try{const r=s.span_to_json(this.__wbg_ptr);return e=r[0],t=r[1],b(r[0],r[1])}finally{s.__wbindgen_free(e,t,1)}}};Symbol.dispose&&(ee.prototype[Symbol.dispose]=ee.prototype.free);var Vn=class be{static __wrap(e){const t=Object.create(be.prototype);return t.__wbg_ptr=e,Ie.register(t,t.__wbg_ptr,t),t}__destroy_into_raw(){const e=this.__wbg_ptr;return this.__wbg_ptr=0,Ie.unregister(this),e}free(){const e=this.__destroy_into_raw();s.__wbg_suggestion_free(e,0)}static from_json(e){const t=O(e,s.__wbindgen_malloc,s.__wbindgen_realloc),r=s.suggestion_from_json(t,h);if(r[2])throw rn(r[1]);return be.__wrap(r[0])}get_replacement_text(){let e,t;try{const r=s.suggestion_get_replacement_text(this.__wbg_ptr);return e=r[0],t=r[1],b(r[0],r[1])}finally{s.__wbindgen_free(e,t,1)}}kind(){return s.suggestion_kind(this.__wbg_ptr)}to_json(){let e,t;try{const r=s.suggestion_to_json(this.__wbg_ptr);return e=r[0],t=r[1],b(r[0],r[1])}finally{s.__wbindgen_free(e,t,1)}}};Symbol.dispose&&(Vn.prototype[Symbol.dispose]=Vn.prototype.free);var Tt=Object.freeze({Replace:0,0:"Replace",Remove:1,1:"Remove",InsertAfter:2,2:"InsertAfter"});function Et(){return s.get_default_lint_config()}function Ot(){let n,e;try{const t=s.get_default_lint_config_as_json();return n=t[0],e=t[1],b(t[0],t[1])}finally{s.__wbindgen_free(n,e,1)}}function Mt(){s.setup()}function Ft(n){let e,t;try{const r=O(n,s.__wbindgen_malloc,s.__wbindgen_realloc),i=s.to_title_case(r,h);return e=i[0],t=i[1],b(i[0],i[1])}finally{s.__wbindgen_free(e,t,1)}}function _t(){return{__proto__:null,"./harper_wasm_slim_bg.js":{__proto__:null,__wbg_Error_30c8987f7c2ed4e2:function(n,e){return Error(b(n,e))},__wbg_String_8564e559799eccda:function(n,e){const t=O(String(e),s.__wbindgen_malloc,s.__wbindgen_realloc),r=h;X().setInt32(n+4,r,!0),X().setInt32(n+0,t,!0)},__wbg___wbindgen_boolean_get_5b446f51afd21013:function(n){const e=n,t=typeof e=="boolean"?e:void 0;return sn(t)?16777215:t?1:0},__wbg___wbindgen_debug_string_4687d8d8c2017d52:function(n,e){const t=O(ye(e),s.__wbindgen_malloc,s.__wbindgen_realloc),r=h;X().setInt32(n+4,r,!0),X().setInt32(n+0,t,!0)},__wbg___wbindgen_is_function_1f9d30630b8b1d3d:function(n){return typeof n=="function"},__wbg___wbindgen_is_object_3c45d4f2dde4e749:function(n){const e=n;return typeof e=="object"&&e!==null},__wbg___wbindgen_is_string_90b56bc79aad6f6c:function(n){return typeof n=="string"},__wbg___wbindgen_jsval_loose_eq_677f21e468d6b461:function(n,e){return n==e},__wbg___wbindgen_number_get_2e0e7dee9f701a71:function(n,e){const t=e,r=typeof t=="number"?t:void 0;X().setFloat64(n+8,sn(r)?0:r,!0),X().setInt32(n+0,!sn(r),!0)},__wbg___wbindgen_string_get_0380ccaa2f57f0d9:function(n,e){const t=e,r=typeof t=="string"?t:void 0;var i=sn(r)?0:O(r,s.__wbindgen_malloc,s.__wbindgen_realloc),a=h;X().setInt32(n+4,a,!0),X().setInt32(n+0,i,!0)},__wbg___wbindgen_throw_41e9ee4f547fc59a:function(n,e){throw new Error(b(n,e))},__wbg_call_6137034ef55c9d0f:function(){return Sn(function(n,e){return n.call(e)},arguments)},__wbg_done_b41a1d26cdb37fb6:function(n){return n.done},__wbg_entries_fb6397112b1de25f:function(n){return Object.entries(n)},__wbg_error_757e9472f8410341:function(n,e){let t,r;try{t=n,r=e,console.error(b(n,e))}finally{s.__wbindgen_free(t,r,1)}},__wbg_getRandomValues_973dabfb0ad1769f:function(){return Sn(function(n,e){globalThis.crypto.getRandomValues(_e(n,e))},arguments)},__wbg_getRandomValues_a608c4436c19407a:function(){return Sn(function(n,e){globalThis.crypto.getRandomValues(_e(n,e))},arguments)},__wbg_getTime_f5a55efff2585d5d:function(n){return n.getTime()},__wbg_get_658f6698067d9515:function(){return Sn(function(n,e){return Reflect.get(n,e)},arguments)},__wbg_get_6c896e0571ddae51:function(n,e){return n[e>>>0]},__wbg_get_unchecked_288889d017702237:function(n,e){return n[e>>>0]},__wbg_instanceof_ArrayBuffer_a99f175873e5d9b8:function(n){let e;try{e=n instanceof ArrayBuffer}catch{e=!1}return e},__wbg_instanceof_Uint8Array_828cef2aaacafc31:function(n){let e;try{e=n instanceof Uint8Array}catch{e=!1}return e},__wbg_iterator_e3c31c892080e444:function(){return Symbol.iterator},__wbg_length_7f3c00c40364105e:function(n){return n.length},__wbg_length_d4bdea10311bd9cf:function(n){return n.length},__wbg_lint_new:function(n){return mn.__wrap(n)},__wbg_lint_unwrap:function(n){return mn.__unwrap(n)},__wbg_log_1f8cbb01c83d06c2:function(n,e,t,r,i,a,o,l){let c,u;try{c=n,u=e,console.log(b(n,e),b(t,r),b(i,a),b(o,l))}finally{s.__wbindgen_free(c,u,1)}},__wbg_log_a54ca6b45e09078a:function(n,e){let t,r;try{t=n,r=e,console.log(b(n,e))}finally{s.__wbindgen_free(t,r,1)}},__wbg_mark_6b7f03786f5e4d61:function(n,e){performance.mark(b(n,e))},__wbg_measure_0e21b33a1c6e3a29:function(){return Sn(function(n,e,t,r){let i,a,o,l;try{i=n,a=e,o=t,l=r,performance.measure(b(n,e),b(t,r))}finally{s.__wbindgen_free(i,a,1),s.__wbindgen_free(o,l,1)}},arguments)},__wbg_new_0_72d020f0c63443d4:function(){return new Date},__wbg_new_1dbf7428bba60a42:function(n){return new Uint8Array(n)},__wbg_new_227d7c05414eb861:function(){return new Error},__wbg_new_28744009d011f847:function(){return new Map},__wbg_new_617a8cdb8bb1130e:function(){return new Object},__wbg_new_ee2291f50781bf1d:function(){return new Array},__wbg_next_33784799010f1bbe:function(n){return n.next},__wbg_next_f4aac29c42af995c:function(){return Sn(function(n){return n.next()},arguments)},__wbg_organizedgroup_new:function(n){return ne.__wrap(n)},__wbg_prototypesetcall_bc27214492979395:function(n,e,t){Uint8Array.prototype.set.call(_e(n,e),t)},__wbg_set_6ae97e73113c4f0b:function(n,e,t){return n.set(e,t)},__wbg_set_6be42768c690e380:function(n,e,t){n[e]=t},__wbg_set_bea140a88be9b277:function(n,e,t){n[e>>>0]=t},__wbg_stack_3b0d974bbf31e44f:function(n,e){const t=e.stack,r=O(t,s.__wbindgen_malloc,s.__wbindgen_realloc),i=h;X().setInt32(n+4,i,!0),X().setInt32(n+0,r,!0)},__wbg_suggestion_new:function(n){return Vn.__wrap(n)},__wbg_value_f3c585ee8f5ba40c:function(n){return n.value},__wbindgen_generic_0000000000000001:function(n){return n},__wbindgen_generic_0000000000000002:function(n,e){return b(n,e)},__wbindgen_init_externref_table:function(){const n=s.__wbindgen_externrefs,e=n.grow(4);n.set(0,void 0),n.set(e+0,void 0),n.set(e+1,null),n.set(e+2,!0),n.set(e+3,!1)}}}}var De=typeof FinalizationRegistry>"u"?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(n=>s.__wbg_lint_free(n,1)),Ce=typeof FinalizationRegistry>"u"?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(n=>s.__wbg_linter_free(n,1)),Ue=typeof FinalizationRegistry>"u"?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(n=>s.__wbg_organizedgroup_free(n,1)),Ve=typeof FinalizationRegistry>"u"?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(n=>s.__wbg_span_free(n,1)),Ie=typeof FinalizationRegistry>"u"?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(n=>s.__wbg_suggestion_free(n,1));function ot(n){const e=s.__externref_table_alloc();return s.__wbindgen_externrefs.set(e,n),e}function se(n,e){if(!(n instanceof e))throw new Error(`expected instance of ${e.name}`)}function ye(n){const e=typeof n;if(e=="number"||e=="boolean"||n==null)return`${n}`;if(e=="string")return`"${n}"`;if(e=="symbol"){const i=n.description;return i==null?"Symbol":`Symbol(${i})`}if(e=="function"){const i=n.name;return typeof i=="string"&&i.length>0?`Function(${i})`:"Function"}if(Array.isArray(n)){const i=n.length;let a="[";i>0&&(a+=ye(n[0]));for(let o=1;o<i;o++)a+=", "+ye(n[o]);return a+="]",a}const t=/\[object ([^\]]+)\]/.exec(toString.call(n));let r;if(t&&t.length>1)r=t[1];else return toString.call(n);if(r=="Object")try{return"Object("+JSON.stringify(n)+")"}catch{return"Object"}return n instanceof Error?`${n.name}: ${n.message}
${n.stack}`:r}function Nn(n,e){n=n>>>0;const t=X(),r=[];for(let i=n;i<n+4*e;i+=4)r.push(s.__wbindgen_externrefs.get(t.getUint32(i,!0)));return s.__externref_drop_slice(n,e),r}function _e(n,e){return n=n>>>0,An().subarray(n/1,n/1+e)}var Fn=null;function zt(){return(Fn===null||Fn.byteLength===0)&&(Fn=new BigUint64Array(s.memory.buffer)),Fn}var pn=null;function X(){return(pn===null||pn.buffer.detached===!0||pn.buffer.detached===void 0&&pn.buffer!==s.memory.buffer)&&(pn=new DataView(s.memory.buffer)),pn}function b(n,e){return Dt(n>>>0,e)}var zn=null;function An(){return(zn===null||zn.byteLength===0)&&(zn=new Uint8Array(s.memory.buffer)),zn}function Sn(n,e){try{return n.apply(this,e)}catch(t){const r=ot(t);s.__wbindgen_exn_store(r)}}function sn(n){return n==null}function kt(n,e){const t=e(n.length*8,8)>>>0;return zt().set(n,t/8),h=n.length,t}function Rt(n,e){const t=e(n.length*1,1)>>>0;return An().set(n,t/1),h=n.length,t}function he(n,e){const t=e(n.length*4,4)>>>0;for(let r=0;r<n.length;r++){const i=ot(n[r]);X().setUint32(t+4*r,i,!0)}return h=n.length,t}function O(n,e,t){if(t===void 0){const l=Dn.encode(n),c=e(l.length,1)>>>0;return An().subarray(c,c+l.length).set(l),h=l.length,c}let r=n.length,i=e(r,1)>>>0;const a=An();let o=0;for(;o<r;o++){const l=n.charCodeAt(o);if(l>127)break;a[i+o]=l}if(o!==r){o!==0&&(n=n.slice(o)),i=t(i,r,r=o+n.length*3,1)>>>0;const l=An().subarray(i+o,i+r),c=Dn.encodeInto(n,l);o+=c.written,i=t(i,r,o,1)>>>0}return h=o,i}function rn(n){const e=s.__wbindgen_externrefs.get(n);return s.__externref_table_dealloc(n),e}var Hn=new TextDecoder("utf-8",{ignoreBOM:!0,fatal:!0});Hn.decode();var Nt=2146435072,oe=0;function Dt(n,e){return oe+=e,oe>=Nt&&(Hn=new TextDecoder("utf-8",{ignoreBOM:!0,fatal:!0}),Hn.decode(),oe=e),Hn.decode(An().subarray(n,n+e))}var Dn=new TextEncoder;"encodeInto"in Dn||(Dn.encodeInto=function(n,e){const t=Dn.encode(n);return e.set(t),{read:n.length,written:t.length}});var h=0,s;function lt(n,e){return s=n.exports,Fn=null,pn=null,zn=null,s.__wbindgen_start(),s}async function Ct(n,e){if(typeof Response=="function"&&n instanceof Response){if(!n.ok)throw new Error(`failed to fetch Wasm: ${n.status} ${n.statusText} fetching '${n.url}'`);if(typeof WebAssembly.instantiateStreaming=="function")try{return await WebAssembly.instantiateStreaming(n,e)}catch(i){if(t(n.type)&&n.headers.get("Content-Type")!=="application/wasm")console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n",i);else throw i}const r=await n.arrayBuffer();return await WebAssembly.instantiate(r,e)}else{const r=await WebAssembly.instantiate(n,e);return r instanceof WebAssembly.Instance?{instance:r,module:n}:r}function t(r){switch(r){case"basic":case"cors":case"default":return!0}return!1}}function Ut(n){if(s!==void 0)return s;n!==void 0&&(Object.getPrototypeOf(n)===Object.prototype?{module:n}=n:console.warn("using deprecated parameters for `initSync()`; pass a single object instead"));const e=_t();return n instanceof WebAssembly.Module||(n=new WebAssembly.Module(n)),lt(new WebAssembly.Instance(n,e))}async function gt(n){if(s!==void 0)return s;n!==void 0&&(Object.getPrototypeOf(n)===Object.prototype?{module_or_path:n}=n:console.warn("using deprecated parameters for the initialization function; pass a single object instead")),n===void 0&&(n=new URL);const e=_t();(typeof n=="string"||typeof Request=="function"&&n instanceof Request||typeof URL=="function"&&n instanceof URL)&&(n=fetch(n));const{instance:t,module:r}=await Ct(await n,e);return lt(t)}var Vt=it({Dialect:()=>It,Language:()=>Bt,Lint:()=>bn,Linter:()=>ve,OrganizedGroup:()=>te,Span:()=>re,Suggestion:()=>In,SuggestionKind:()=>Pt,default:()=>tr,get_default_lint_config:()=>Jt,get_default_lint_config_as_json:()=>Gt,initSync:()=>er,setup:()=>qt,to_title_case:()=>Ht}),It=Object.freeze({American:0,0:"American",British:1,1:"British",Australian:2,2:"Australian",Canadian:3,3:"Canadian",Indian:4,4:"Indian"}),Bt=Object.freeze({Plain:0,0:"Plain",Markdown:1,1:"Markdown",Typst:2,2:"Typst"}),bn=class Kn{static __wrap(e){const t=Object.create(Kn.prototype);return t.__wbg_ptr=e,Be.register(t,t.__wbg_ptr,t),t}static __unwrap(e){return e instanceof Kn?e.__destroy_into_raw():0}__destroy_into_raw(){const e=this.__wbg_ptr;return this.__wbg_ptr=0,Be.unregister(this),e}free(){const e=this.__destroy_into_raw();_.__wbg_lint_free(e,0)}static from_json(e){const t=M(e,_.__wbindgen_malloc,_.__wbindgen_realloc),r=_.lint_from_json(t,v);if(r[2])throw an(r[1]);return Kn.__wrap(r[0])}get_problem_text(){let e,t;try{const r=_.lint_get_problem_text(this.__wbg_ptr);return e=r[0],t=r[1],y(r[0],r[1])}finally{_.__wbindgen_free(e,t,1)}}lint_kind(){let e,t;try{const r=_.lint_lint_kind(this.__wbg_ptr);return e=r[0],t=r[1],y(r[0],r[1])}finally{_.__wbindgen_free(e,t,1)}}lint_kind_pretty(){let e,t;try{const r=_.lint_lint_kind_pretty(this.__wbg_ptr);return e=r[0],t=r[1],y(r[0],r[1])}finally{_.__wbindgen_free(e,t,1)}}message(){let e,t;try{const r=_.lint_message(this.__wbg_ptr);return e=r[0],t=r[1],y(r[0],r[1])}finally{_.__wbindgen_free(e,t,1)}}message_html(){let e,t;try{const r=_.lint_message_html(this.__wbg_ptr);return e=r[0],t=r[1],y(r[0],r[1])}finally{_.__wbindgen_free(e,t,1)}}span(){const e=_.lint_span(this.__wbg_ptr);return re.__wrap(e)}suggestion_count(){return _.lint_suggestion_count(this.__wbg_ptr)>>>0}suggestions(){const e=_.lint_suggestions(this.__wbg_ptr);var t=Cn(e[0],e[1]);return _.__wbindgen_free(e[0],e[1]*4,4),t}to_json(){let e,t;try{const r=_.lint_to_json(this.__wbg_ptr);return e=r[0],t=r[1],y(r[0],r[1])}finally{_.__wbindgen_free(e,t,1)}}};Symbol.dispose&&(bn.prototype[Symbol.dispose]=bn.prototype.free);var ve=class $e{static __wrap(e){const t=Object.create($e.prototype);return t.__wbg_ptr=e,Pe.register(t,t.__wbg_ptr,t),t}__destroy_into_raw(){const e=this.__wbg_ptr;return this.__wbg_ptr=0,Pe.unregister(this),e}free(){const e=this.__destroy_into_raw();_.__wbg_linter_free(e,0)}apply_suggestion(e,t,r){let i,a;try{const c=M(e,_.__wbindgen_malloc,_.__wbindgen_realloc),u=v;le(t,bn),le(r,In);const f=_.linter_apply_suggestion(this.__wbg_ptr,c,u,t.__wbg_ptr,r.__wbg_ptr);var o=f[0],l=f[1];if(f[3])throw o=0,l=0,an(f[2]);return i=o,a=l,y(o,l)}finally{_.__wbindgen_free(i,a,1)}}clear_ignored_lints(){_.linter_clear_ignored_lints(this.__wbg_ptr)}clear_words(){_.linter_clear_words(this.__wbg_ptr)}context_hash(e,t){const r=M(e,_.__wbindgen_malloc,_.__wbindgen_realloc),i=v;le(t,bn);const a=_.linter_context_hash(this.__wbg_ptr,r,i,t.__wbg_ptr);return BigInt.asUintN(64,a)}export_ignored_lints(){let e,t;try{const r=_.linter_export_ignored_lints(this.__wbg_ptr);return e=r[0],t=r[1],y(r[0],r[1])}finally{_.__wbindgen_free(e,t,1)}}export_words(){const e=_.linter_export_words(this.__wbg_ptr);var t=Cn(e[0],e[1]);return _.__wbindgen_free(e[0],e[1]*4,4),t}generate_stats_file(){let e,t;try{const r=_.linter_generate_stats_file(this.__wbg_ptr);return e=r[0],t=r[1],y(r[0],r[1])}finally{_.__wbindgen_free(e,t,1)}}get_dialect(){return _.linter_get_dialect(this.__wbg_ptr)}get_lint_config_as_json(){let e,t;try{const r=_.linter_get_lint_config_as_json(this.__wbg_ptr);return e=r[0],t=r[1],y(r[0],r[1])}finally{_.__wbindgen_free(e,t,1)}}get_lint_config_as_object(){return _.linter_get_lint_config_as_object(this.__wbg_ptr)}get_lint_descriptions_as_json(){let e,t;try{const r=_.linter_get_lint_descriptions_as_json(this.__wbg_ptr);return e=r[0],t=r[1],y(r[0],r[1])}finally{_.__wbindgen_free(e,t,1)}}get_lint_descriptions_as_object(){return _.linter_get_lint_descriptions_as_object(this.__wbg_ptr)}get_lint_descriptions_html_as_json(){let e,t;try{const r=_.linter_get_lint_descriptions_html_as_json(this.__wbg_ptr);return e=r[0],t=r[1],y(r[0],r[1])}finally{_.__wbindgen_free(e,t,1)}}get_lint_descriptions_html_as_object(){return _.linter_get_lint_descriptions_html_as_object(this.__wbg_ptr)}get_structured_lint_config_as_json(){let e,t;try{const r=_.linter_get_structured_lint_config_as_json(this.__wbg_ptr);return e=r[0],t=r[1],y(r[0],r[1])}finally{_.__wbindgen_free(e,t,1)}}get_structured_lint_config_as_object(){return _.linter_get_structured_lint_config_as_object(this.__wbg_ptr)}ignore_hashes(e){const t=Qt(e,_.__wbindgen_malloc),r=v;_.linter_ignore_hashes(this.__wbg_ptr,t,r)}ignore_lints(e,t){const r=M(e,_.__wbindgen_malloc,_.__wbindgen_realloc),i=v,a=Ae(t,_.__wbindgen_malloc),o=v;_.linter_ignore_lints(this.__wbg_ptr,r,i,a,o)}import_ignored_lints(e){const t=M(e,_.__wbindgen_malloc,_.__wbindgen_realloc),r=v,i=_.linter_import_ignored_lints(this.__wbg_ptr,t,r);if(i[1])throw an(i[0])}import_stats_file(e){const t=M(e,_.__wbindgen_malloc,_.__wbindgen_realloc),r=v,i=_.linter_import_stats_file(this.__wbg_ptr,t,r);if(i[1])throw an(i[0])}import_weirpack(e){const t=Yt(e,_.__wbindgen_malloc),r=v,i=_.linter_import_weirpack(this.__wbg_ptr,t,r);if(i[2])throw an(i[1]);return an(i[0])}import_words(e){const t=Ae(e,_.__wbindgen_malloc),r=v;_.linter_import_words(this.__wbg_ptr,t,r)}is_likely_english(e){const t=M(e,_.__wbindgen_malloc,_.__wbindgen_realloc),r=v;return _.linter_is_likely_english(this.__wbg_ptr,t,r)!==0}isolate_english(e){let t,r;try{const i=M(e,_.__wbindgen_malloc,_.__wbindgen_realloc),a=v,o=_.linter_isolate_english(this.__wbg_ptr,i,a);return t=o[0],r=o[1],y(o[0],o[1])}finally{_.__wbindgen_free(t,r,1)}}lint(e,t,r,i,a,o){const l=M(e,_.__wbindgen_malloc,_.__wbindgen_realloc),c=v;var u=_n(i)?0:M(i,_.__wbindgen_malloc,_.__wbindgen_realloc),f=v;const g=_.linter_lint(this.__wbg_ptr,l,c,t,r,u,f,a,o);var d=Cn(g[0],g[1]);return _.__wbindgen_free(g[0],g[1]*4,4),d}static new(e){const t=_.linter_new(e);return $e.__wrap(t)}organized_lints(e,t,r,i,a,o){const l=M(e,_.__wbindgen_malloc,_.__wbindgen_realloc),c=v;var u=_n(i)?0:M(i,_.__wbindgen_malloc,_.__wbindgen_realloc),f=v;const g=_.linter_organized_lints(this.__wbg_ptr,l,c,t,r,u,f,a,o);var d=Cn(g[0],g[1]);return _.__wbindgen_free(g[0],g[1]*4,4),d}set_lint_config_from_json(e){const t=M(e,_.__wbindgen_malloc,_.__wbindgen_realloc),r=v,i=_.linter_set_lint_config_from_json(this.__wbg_ptr,t,r);if(i[1])throw an(i[0])}set_lint_config_from_object(e){const t=_.linter_set_lint_config_from_object(this.__wbg_ptr,e);if(t[1])throw an(t[0])}summarize_stats(e,t){return _.linter_summarize_stats(this.__wbg_ptr,!_n(e),_n(e)?BigInt(0):e,!_n(t),_n(t)?BigInt(0):t)}};Symbol.dispose&&(ve.prototype[Symbol.dispose]=ve.prototype.free);var te=class ct{static __wrap(e){const t=Object.create(ct.prototype);return t.__wbg_ptr=e,Je.register(t,t.__wbg_ptr,t),t}__destroy_into_raw(){const e=this.__wbg_ptr;return this.__wbg_ptr=0,Je.unregister(this),e}free(){const e=this.__destroy_into_raw();_.__wbg_organizedgroup_free(e,0)}get group(){let e,t;try{const r=_.__wbg_get_organizedgroup_group(this.__wbg_ptr);return e=r[0],t=r[1],y(r[0],r[1])}finally{_.__wbindgen_free(e,t,1)}}get lints(){const e=_.__wbg_get_organizedgroup_lints(this.__wbg_ptr);var t=Cn(e[0],e[1]);return _.__wbindgen_free(e[0],e[1]*4,4),t}set group(e){const t=M(e,_.__wbindgen_malloc,_.__wbindgen_realloc),r=v;_.__wbg_set_organizedgroup_group(this.__wbg_ptr,t,r)}set lints(e){const t=Ae(e,_.__wbindgen_malloc),r=v;_.__wbg_set_organizedgroup_lints(this.__wbg_ptr,t,r)}};Symbol.dispose&&(te.prototype[Symbol.dispose]=te.prototype.free);var re=class Qn{static __wrap(e){const t=Object.create(Qn.prototype);return t.__wbg_ptr=e,Ge.register(t,t.__wbg_ptr,t),t}__destroy_into_raw(){const e=this.__wbg_ptr;return this.__wbg_ptr=0,Ge.unregister(this),e}free(){const e=this.__destroy_into_raw();_.__wbg_span_free(e,0)}get end(){return _.__wbg_get_span_end(this.__wbg_ptr)>>>0}get start(){return _.__wbg_get_span_start(this.__wbg_ptr)>>>0}set end(e){_.__wbg_set_span_end(this.__wbg_ptr,e)}set start(e){_.__wbg_set_span_start(this.__wbg_ptr,e)}static from_json(e){const t=M(e,_.__wbindgen_malloc,_.__wbindgen_realloc),r=_.span_from_json(t,v);if(r[2])throw an(r[1]);return Qn.__wrap(r[0])}is_empty(){return _.span_is_empty(this.__wbg_ptr)!==0}len(){return _.span_len(this.__wbg_ptr)>>>0}static new(e,t){const r=_.span_new(e,t);return Qn.__wrap(r)}to_json(){let e,t;try{const r=_.span_to_json(this.__wbg_ptr);return e=r[0],t=r[1],y(r[0],r[1])}finally{_.__wbindgen_free(e,t,1)}}};Symbol.dispose&&(re.prototype[Symbol.dispose]=re.prototype.free);var In=class Se{static __wrap(e){const t=Object.create(Se.prototype);return t.__wbg_ptr=e,qe.register(t,t.__wbg_ptr,t),t}__destroy_into_raw(){const e=this.__wbg_ptr;return this.__wbg_ptr=0,qe.unregister(this),e}free(){const e=this.__destroy_into_raw();_.__wbg_suggestion_free(e,0)}static from_json(e){const t=M(e,_.__wbindgen_malloc,_.__wbindgen_realloc),r=_.suggestion_from_json(t,v);if(r[2])throw an(r[1]);return Se.__wrap(r[0])}get_replacement_text(){let e,t;try{const r=_.suggestion_get_replacement_text(this.__wbg_ptr);return e=r[0],t=r[1],y(r[0],r[1])}finally{_.__wbindgen_free(e,t,1)}}kind(){return _.suggestion_kind(this.__wbg_ptr)}to_json(){let e,t;try{const r=_.suggestion_to_json(this.__wbg_ptr);return e=r[0],t=r[1],y(r[0],r[1])}finally{_.__wbindgen_free(e,t,1)}}};Symbol.dispose&&(In.prototype[Symbol.dispose]=In.prototype.free);var Pt=Object.freeze({Replace:0,0:"Replace",Remove:1,1:"Remove",InsertAfter:2,2:"InsertAfter"});function Jt(){return _.get_default_lint_config()}function Gt(){let n,e;try{const t=_.get_default_lint_config_as_json();return n=t[0],e=t[1],y(t[0],t[1])}finally{_.__wbindgen_free(n,e,1)}}function qt(){_.setup()}function Ht(n){let e,t;try{const r=M(n,_.__wbindgen_malloc,_.__wbindgen_realloc),i=_.to_title_case(r,v);return e=i[0],t=i[1],y(i[0],i[1])}finally{_.__wbindgen_free(e,t,1)}}function ft(){return{__proto__:null,"./harper_wasm_bg.js":{__proto__:null,__wbg_Error_30c8987f7c2ed4e2:function(n,e){return Error(y(n,e))},__wbg_String_8564e559799eccda:function(n,e){const t=M(String(e),_.__wbindgen_malloc,_.__wbindgen_realloc),r=v;Z().setInt32(n+4,r,!0),Z().setInt32(n+0,t,!0)},__wbg___wbindgen_boolean_get_5b446f51afd21013:function(n){const e=n,t=typeof e=="boolean"?e:void 0;return _n(t)?16777215:t?1:0},__wbg___wbindgen_debug_string_4687d8d8c2017d52:function(n,e){const t=M(je(e),_.__wbindgen_malloc,_.__wbindgen_realloc),r=v;Z().setInt32(n+4,r,!0),Z().setInt32(n+0,t,!0)},__wbg___wbindgen_is_function_1f9d30630b8b1d3d:function(n){return typeof n=="function"},__wbg___wbindgen_is_object_3c45d4f2dde4e749:function(n){const e=n;return typeof e=="object"&&e!==null},__wbg___wbindgen_is_string_90b56bc79aad6f6c:function(n){return typeof n=="string"},__wbg___wbindgen_jsval_loose_eq_677f21e468d6b461:function(n,e){return n==e},__wbg___wbindgen_number_get_2e0e7dee9f701a71:function(n,e){const t=e,r=typeof t=="number"?t:void 0;Z().setFloat64(n+8,_n(r)?0:r,!0),Z().setInt32(n+0,!_n(r),!0)},__wbg___wbindgen_string_get_0380ccaa2f57f0d9:function(n,e){const t=e,r=typeof t=="string"?t:void 0;var i=_n(r)?0:M(r,_.__wbindgen_malloc,_.__wbindgen_realloc),a=v;Z().setInt32(n+4,a,!0),Z().setInt32(n+0,i,!0)},__wbg___wbindgen_throw_41e9ee4f547fc59a:function(n,e){throw new Error(y(n,e))},__wbg_call_6137034ef55c9d0f:function(){return jn(function(n,e){return n.call(e)},arguments)},__wbg_done_b41a1d26cdb37fb6:function(n){return n.done},__wbg_entries_fb6397112b1de25f:function(n){return Object.entries(n)},__wbg_error_757e9472f8410341:function(n,e){let t,r;try{t=n,r=e,console.error(y(n,e))}finally{_.__wbindgen_free(t,r,1)}},__wbg_getRandomValues_973dabfb0ad1769f:function(){return jn(function(n,e){globalThis.crypto.getRandomValues(ge(n,e))},arguments)},__wbg_getRandomValues_a608c4436c19407a:function(){return jn(function(n,e){globalThis.crypto.getRandomValues(ge(n,e))},arguments)},__wbg_getTime_f5a55efff2585d5d:function(n){return n.getTime()},__wbg_get_658f6698067d9515:function(){return jn(function(n,e){return Reflect.get(n,e)},arguments)},__wbg_get_6c896e0571ddae51:function(n,e){return n[e>>>0]},__wbg_get_unchecked_288889d017702237:function(n,e){return n[e>>>0]},__wbg_instanceof_ArrayBuffer_a99f175873e5d9b8:function(n){let e;try{e=n instanceof ArrayBuffer}catch{e=!1}return e},__wbg_instanceof_Uint8Array_828cef2aaacafc31:function(n){let e;try{e=n instanceof Uint8Array}catch{e=!1}return e},__wbg_iterator_e3c31c892080e444:function(){return Symbol.iterator},__wbg_length_7f3c00c40364105e:function(n){return n.length},__wbg_length_d4bdea10311bd9cf:function(n){return n.length},__wbg_lint_new:function(n){return bn.__wrap(n)},__wbg_lint_unwrap:function(n){return bn.__unwrap(n)},__wbg_log_1f8cbb01c83d06c2:function(n,e,t,r,i,a,o,l){let c,u;try{c=n,u=e,console.log(y(n,e),y(t,r),y(i,a),y(o,l))}finally{_.__wbindgen_free(c,u,1)}},__wbg_log_a54ca6b45e09078a:function(n,e){let t,r;try{t=n,r=e,console.log(y(n,e))}finally{_.__wbindgen_free(t,r,1)}},__wbg_mark_6b7f03786f5e4d61:function(n,e){performance.mark(y(n,e))},__wbg_measure_0e21b33a1c6e3a29:function(){return jn(function(n,e,t,r){let i,a,o,l;try{i=n,a=e,o=t,l=r,performance.measure(y(n,e),y(t,r))}finally{_.__wbindgen_free(i,a,1),_.__wbindgen_free(o,l,1)}},arguments)},__wbg_new_0_72d020f0c63443d4:function(){return new Date},__wbg_new_1dbf7428bba60a42:function(n){return new Uint8Array(n)},__wbg_new_227d7c05414eb861:function(){return new Error},__wbg_new_28744009d011f847:function(){return new Map},__wbg_new_617a8cdb8bb1130e:function(){return new Object},__wbg_new_ee2291f50781bf1d:function(){return new Array},__wbg_next_33784799010f1bbe:function(n){return n.next},__wbg_next_f4aac29c42af995c:function(){return jn(function(n){return n.next()},arguments)},__wbg_organizedgroup_new:function(n){return te.__wrap(n)},__wbg_prototypesetcall_bc27214492979395:function(n,e,t){Uint8Array.prototype.set.call(ge(n,e),t)},__wbg_set_6ae97e73113c4f0b:function(n,e,t){return n.set(e,t)},__wbg_set_6be42768c690e380:function(n,e,t){n[e]=t},__wbg_set_bea140a88be9b277:function(n,e,t){n[e>>>0]=t},__wbg_stack_3b0d974bbf31e44f:function(n,e){const t=e.stack,r=M(t,_.__wbindgen_malloc,_.__wbindgen_realloc),i=v;Z().setInt32(n+4,i,!0),Z().setInt32(n+0,r,!0)},__wbg_suggestion_new:function(n){return In.__wrap(n)},__wbg_value_f3c585ee8f5ba40c:function(n){return n.value},__wbindgen_generic_0000000000000001:function(n){return n},__wbindgen_generic_0000000000000002:function(n,e){return y(n,e)},__wbindgen_init_externref_table:function(){const n=_.__wbindgen_externrefs,e=n.grow(4);n.set(0,void 0),n.set(e+0,void 0),n.set(e+1,null),n.set(e+2,!0),n.set(e+3,!1)}}}}var Be=typeof FinalizationRegistry>"u"?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(n=>_.__wbg_lint_free(n,1)),Pe=typeof FinalizationRegistry>"u"?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(n=>_.__wbg_linter_free(n,1)),Je=typeof FinalizationRegistry>"u"?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(n=>_.__wbg_organizedgroup_free(n,1)),Ge=typeof FinalizationRegistry>"u"?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(n=>_.__wbg_span_free(n,1)),qe=typeof FinalizationRegistry>"u"?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(n=>_.__wbg_suggestion_free(n,1));function ut(n){const e=_.__externref_table_alloc();return _.__wbindgen_externrefs.set(e,n),e}function le(n,e){if(!(n instanceof e))throw new Error(`expected instance of ${e.name}`)}function je(n){const e=typeof n;if(e=="number"||e=="boolean"||n==null)return`${n}`;if(e=="string")return`"${n}"`;if(e=="symbol"){const i=n.description;return i==null?"Symbol":`Symbol(${i})`}if(e=="function"){const i=n.name;return typeof i=="string"&&i.length>0?`Function(${i})`:"Function"}if(Array.isArray(n)){const i=n.length;let a="[";i>0&&(a+=je(n[0]));for(let o=1;o<i;o++)a+=", "+je(n[o]);return a+="]",a}const t=/\[object ([^\]]+)\]/.exec(toString.call(n));let r;if(t&&t.length>1)r=t[1];else return toString.call(n);if(r=="Object")try{return"Object("+JSON.stringify(n)+")"}catch{return"Object"}return n instanceof Error?`${n.name}: ${n.message}
${n.stack}`:r}function Cn(n,e){n=n>>>0;const t=Z(),r=[];for(let i=n;i<n+4*e;i+=4)r.push(_.__wbindgen_externrefs.get(t.getUint32(i,!0)));return _.__externref_drop_slice(n,e),r}function ge(n,e){return n=n>>>0,xn().subarray(n/1,n/1+e)}var kn=null;function Kt(){return(kn===null||kn.byteLength===0)&&(kn=new BigUint64Array(_.memory.buffer)),kn}var wn=null;function Z(){return(wn===null||wn.buffer.detached===!0||wn.buffer.detached===void 0&&wn.buffer!==_.memory.buffer)&&(wn=new DataView(_.memory.buffer)),wn}function y(n,e){return Zt(n>>>0,e)}var Rn=null;function xn(){return(Rn===null||Rn.byteLength===0)&&(Rn=new Uint8Array(_.memory.buffer)),Rn}function jn(n,e){try{return n.apply(this,e)}catch(t){const r=ut(t);_.__wbindgen_exn_store(r)}}function _n(n){return n==null}function Qt(n,e){const t=e(n.length*8,8)>>>0;return Kt().set(n,t/8),v=n.length,t}function Yt(n,e){const t=e(n.length*1,1)>>>0;return xn().set(n,t/1),v=n.length,t}function Ae(n,e){const t=e(n.length*4,4)>>>0;for(let r=0;r<n.length;r++){const i=ut(n[r]);Z().setUint32(t+4*r,i,!0)}return v=n.length,t}function M(n,e,t){if(t===void 0){const l=Un.encode(n),c=e(l.length,1)>>>0;return xn().subarray(c,c+l.length).set(l),v=l.length,c}let r=n.length,i=e(r,1)>>>0;const a=xn();let o=0;for(;o<r;o++){const l=n.charCodeAt(o);if(l>127)break;a[i+o]=l}if(o!==r){o!==0&&(n=n.slice(o)),i=t(i,r,r=o+n.length*3,1)>>>0;const l=xn().subarray(i+o,i+r),c=Un.encodeInto(n,l);o+=c.written,i=t(i,r,o,1)>>>0}return v=o,i}function an(n){const e=_.__wbindgen_externrefs.get(n);return _.__externref_table_dealloc(n),e}var Yn=new TextDecoder("utf-8",{ignoreBOM:!0,fatal:!0});Yn.decode();var Xt=2146435072,ce=0;function Zt(n,e){return ce+=e,ce>=Xt&&(Yn=new TextDecoder("utf-8",{ignoreBOM:!0,fatal:!0}),Yn.decode(),ce=e),Yn.decode(xn().subarray(n,n+e))}var Un=new TextEncoder;"encodeInto"in Un||(Un.encodeInto=function(n,e){const t=Un.encode(n);return e.set(t),{read:n.length,written:t.length}});var v=0,_;function dt(n,e){return _=n.exports,kn=null,wn=null,Rn=null,_.__wbindgen_start(),_}async function nr(n,e){if(typeof Response=="function"&&n instanceof Response){if(!n.ok)throw new Error(`failed to fetch Wasm: ${n.status} ${n.statusText} fetching '${n.url}'`);if(typeof WebAssembly.instantiateStreaming=="function")try{return await WebAssembly.instantiateStreaming(n,e)}catch(i){if(t(n.type)&&n.headers.get("Content-Type")!=="application/wasm")console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n",i);else throw i}const r=await n.arrayBuffer();return await WebAssembly.instantiate(r,e)}else{const r=await WebAssembly.instantiate(n,e);return r instanceof WebAssembly.Instance?{instance:r,module:n}:r}function t(r){switch(r){case"basic":case"cors":case"default":return!0}return!1}}function er(n){if(_!==void 0)return _;n!==void 0&&(Object.getPrototypeOf(n)===Object.prototype?{module:n}=n:console.warn("using deprecated parameters for `initSync()`; pass a single object instead"));const e=ft();return n instanceof WebAssembly.Module||(n=new WebAssembly.Module(n)),dt(new WebAssembly.Instance(n,e))}async function tr(n){if(_!==void 0)return _;n!==void 0&&(Object.getPrototypeOf(n)===Object.prototype?{module_or_path:n}=n:console.warn("using deprecated parameters for the initialization function; pass a single object instead")),n===void 0&&(n=new URL);const e=ft();(typeof n=="string"||typeof Request=="function"&&n instanceof Request||typeof URL=="function"&&n instanceof URL)&&(n=fetch(n));const{instance:t,module:r}=await nr(await n,e);return dt(t)}var ze=class Xn extends Promise{#e;#n;constructor(e){super(t=>{t()}),this.#e=e}static from(e){return new Xn(t=>{t(e())})}static resolve(e){return new Xn(t=>{t(e)})}static reject(e){return new Xn((t,r)=>{r(e)})}then(e,t){return this.#n??=new Promise(this.#e),this.#n.then(e,t)}catch(e){return this.#n??=new Promise(this.#e),this.#n.catch(e)}finally(e){return this.#n??=new Promise(this.#e),this.#n.finally(e)}},rr=(n,e,t,r)=>{if(t==="length"||t==="prototype"||t==="arguments"||t==="caller")return;const i=Object.getOwnPropertyDescriptor(n,t),a=Object.getOwnPropertyDescriptor(e,t);!ir(i,a)&&r||Object.defineProperty(n,t,a)},ir=function(n,e){return n===void 0||n.configurable||n.writable===e.writable&&n.enumerable===e.enumerable&&n.configurable===e.configurable&&(n.writable||n.value===e.value)},ar=(n,e)=>{const t=Object.getPrototypeOf(e);t!==Object.getPrototypeOf(n)&&Object.setPrototypeOf(n,t)},sr=(n,e)=>`/* Wrapped ${n}*/
${e}`,_r=Object.getOwnPropertyDescriptor(Function.prototype,"toString"),or=Object.getOwnPropertyDescriptor(Function.prototype.toString,"name"),lr=(n,e,t)=>{const r=t===""?"":`with ${t.trim()}() `,i=sr.bind(null,r,e.toString());Object.defineProperty(i,"name",or),Object.defineProperty(n,"toString",{..._r,value:i})};function gr(n,e,{ignoreNonConfigurable:t=!1}={}){const{name:r}=n;for(const i of Reflect.ownKeys(e))rr(n,e,i,t);return ar(n,e),lr(n,e,r),n}var cr=new WeakMap;function He(n,{cacheKey:e=([r])=>r,cache:t=new Map}={}){const r=new Map,i=function(...a){const o=e(a);if(r.has(o))return r.get(o);const l=(async()=>{try{if(t&&await t.has(o))return await t.get(o);const c=await n.apply(this,a);try{return c}finally{t&&await t.set(o,c)}}finally{r.delete(o)}})();return r.set(o,l),l};return gr(i,n,{ignoreNonConfigurable:!0}),cr.set(i,t),i}function pt(n){return n.includes("harper_wasm_slim")?"slim":"full"}function fr(n){return n.glueFlavor??pt(typeof n.url=="string"?n.url:n.url.href)}function ur(n){return n==="slim"?Wt:Vt}function dr(n,e){return e==="slim"?n:n.includes("harper_wasm_bg.wasm")?n.replace("harper_wasm_bg.wasm","harper_wasm_slim_bg.wasm"):null}function Ke(n){return typeof process<"u"&&n.startsWith("file://")?Lt(()=>import("./__vite-browser-external-BIHI7g3E.js"),[]).then(e=>new Promise((t,r)=>{e.readFile(new URL(n).pathname,(i,a)=>{i&&r(i),t(a)})})):n}async function Qe(n,e){const t=ur(e),r=dr(n,e);if(r!=null)try{await gt({module_or_path:Ke(r)})}catch(i){if(e==="slim")throw i}return await t.default({module_or_path:Ke(n)}),t}var pr={full:He(n=>Qe(n,"full")),slim:He(n=>Qe(n,"slim"))};function wt(n,e){return pr[e](n)}function Gr(n,e){return mt.create(n,e)}var mt=class{url="";glueFlavor="full";inner=null;static create(n,e){const t=new wr;return t.url=n,t.glueFlavor=e??pt(typeof n=="string"?n:n.href),t.inner=ze.from(()=>wt(typeof t.url=="string"?t.url:t.url.href,t.glueFlavor)),t}async getDefaultLintConfigAsJSON(){return(await this.inner).get_default_lint_config_as_json()}async getDefaultLintConfig(){return(await this.inner).get_default_lint_config()}async toTitleCase(n){return(await this.inner).to_title_case(n)}async setup(){(await this.inner).setup()}},wr=class extends mt{async createLinter(n){return(await this.getBinaryModule()).Linter.new(n??at.American)}async getBinaryModule(){return await ze.from(()=>wt(typeof this.url=="string"?this.url:this.url.href,this.glueFlavor))}};function mr(n){switch(n){case"plaintext":return Mn.Plain;case"typst":return Mn.Typst;case"markdown":case void 0:return Mn.Markdown;default:return console.warn(`Unknown Harper language '${String(n)}'; using markdown.`),Mn.Markdown}}function Ye(n,e){return[n,mr(e?.language),e?.forceAllHeadings??!1,e?.regex_mask,e?.dedup??!0,e?.isolateEnglish??!1]}var qr=class{binary;inner;disposed=!1;constructor(n){this.binary=n.binary,this.binary.setup(),this.inner=this.createInner(n.dialect)}createInner(n){return ze.from(async()=>(await this.binary.setup(),this.binary.createLinter(n)))}async setup(){await this.lint("",{language:"plaintext"});const n=await this.exportIgnoredLints();await this.importIgnoredLints(n)}async lint(n,e){return(await this.inner).lint(...Ye(n,e))}async organizedLints(n,e){const t=(await this.inner).organized_lints(...Ye(n,e)),r={};for(const i of t)r[i.group]=i.lints,i.free();return r}async applySuggestion(n,e,t){return(await this.inner).apply_suggestion(n,e,t)}async isLikelyEnglish(n){return(await this.inner).is_likely_english(n)}async isolateEnglish(n){return(await this.inner).isolate_english(n)}async getLintConfig(){return(await this.inner).get_lint_config_as_object()}async getDefaultLintConfigAsJSON(){return await this.binary.getDefaultLintConfigAsJSON()}async getDefaultLintConfig(){return await this.binary.getDefaultLintConfig()}async getStructuredLintConfig(){return(await this.inner).get_structured_lint_config_as_object()}async getStructuredLintConfigJSON(){return(await this.inner).get_structured_lint_config_as_json()}async setLintConfig(n){(await this.inner).set_lint_config_from_object(n)}async getLintConfigAsJSON(){return(await this.inner).get_lint_config_as_json()}async setLintConfigWithJSON(n){(await this.inner).set_lint_config_from_json(n)}async toTitleCase(n){return await this.binary.toTitleCase(n)}async getLintDescriptions(){return(await this.inner).get_lint_descriptions_as_object()}async getLintDescriptionsAsJSON(){return(await this.inner).get_lint_descriptions_as_json()}async getLintDescriptionsHTML(){return(await this.inner).get_lint_descriptions_html_as_object()}async getLintDescriptionsHTMLAsJSON(){return(await this.inner).get_lint_descriptions_html_as_json()}async ignoreLint(n,e){return await this.ignoreLints(n,[e])}async ignoreLints(n,e){(await this.inner).ignore_lints(n,e)}async ignoreLintHash(n){(await this.inner).ignore_hashes(new BigUint64Array([n]))}async exportIgnoredLints(){return(await this.inner).export_ignored_lints()}async importIgnoredLints(n){(await this.inner).import_ignored_lints(n)}async contextHash(n,e){return(await this.inner).context_hash(n,e)}async clearIgnoredLints(){(await this.inner).clear_ignored_lints()}async clearWords(){return(await this.inner).clear_words()}async importWords(n){return(await this.inner).import_words(n)}async exportWords(){return(await this.inner).export_words()}async getDialect(){return(await this.inner).get_dialect()}async setDialect(n){const e=await this.inner;return e.get_dialect()!==n&&(e.free(),this.inner=this.createInner(n)),Promise.resolve()}async summarizeStats(n,e){return(await this.inner).summarize_stats(n,e)}async generateStatsFile(){return(await this.inner).generate_stats_file()}async importStatsFile(n){return(await this.inner).import_stats_file(n)}async loadWeirpackFromBlob(n){const e=new Uint8Array(await n.arrayBuffer());return this.loadWeirpackFromBytes(e)}async loadWeirpackFromBytes(n){const e=await this.inner,t=n instanceof Uint8Array?n:Uint8Array.from(n);return e.import_weirpack(t)}async dispose(){this.disposed||(this.disposed=!0,(await this.inner).free())}};function br(n,e){if(!n)throw new Error("Assertion failed")}var yr=class{binary;constructor(n){this.binary=n,this.binary.setup()}async serializeArg(n){const{Lint:e,Span:t,Suggestion:r}=await this.binary.getBinaryModule();if(Array.isArray(n))return{json:JSON.stringify(await Promise.all(n.map(a=>this.serializeArg(a)))),type:"Array"};const i=typeof n;switch(i){case"string":case"number":case"boolean":case"undefined":return{json:JSON.stringify(n),type:i};case"bigint":return{json:n.toString(),type:i}}if(n.to_json!==void 0){const a=n.to_json();let o;const l=n.constructor?.name;if(n instanceof e||l==="Lint"?o="Lint":n instanceof r||l==="Suggestion"?o="Suggestion":(n instanceof t||l==="Span")&&(o="Span"),o===void 0)throw new Error("Unhandled case: type undefined");return{json:a,type:o}}if(i=="object")return{json:JSON.stringify(await Promise.all(Object.entries(n).map(([a,o])=>this.serializeArg([a,o])))),type:"object"};throw new Error(`Unhandled case: ${n}`)}async serialize(n){return{procName:n.procName,args:await Promise.all(n.args.map(e=>this.serializeArg(e)))}}async deserializeArg(n){const{Lint:e,Span:t,Suggestion:r}=await this.binary.getBinaryModule();switch(n.type){case"bigint":return BigInt(n.json);case"undefined":return;case"boolean":case"number":case"string":return JSON.parse(n.json);case"Suggestion":return r.from_json(n.json);case"Lint":return e.from_json(n.json);case"Span":return t.from_json(n.json);case"Array":{const i=JSON.parse(n.json);return br(Array.isArray(i)),await Promise.all(i.map(a=>this.deserializeArg(a)))}case"object":{const i=JSON.parse(n.json);return Object.fromEntries(await Promise.all(i.map(a=>this.deserializeArg(a))))}default:throw new Error(`Unhandled case: ${n.type}`)}}async deserialize(n){return{procName:n.procName,args:await Promise.all(n.args.map(e=>this.deserializeArg(e)))}}},bt=`// \\0rolldown/runtime.js
var __defProp = Object.defineProperty;
var __exportAll = (all, no_symbols) => {
	let target = {};
	for (var name in all) __defProp(target, name, {
		get: all[name],
		enumerable: true
	});
	if (!no_symbols) __defProp(target, Symbol.toStringTag, { value: "Module" });
	return target;
};
// ../../harper-wasm/pkg/harper_wasm_slim.js
var harper_wasm_slim_exports = /* @__PURE__ */ __exportAll({
	Dialect: () => Dialect$1,
	Language: () => Language$1,
	Lint: () => Lint$1,
	Linter: () => Linter$1,
	OrganizedGroup: () => OrganizedGroup$1,
	Span: () => Span$1,
	Suggestion: () => Suggestion$1,
	SuggestionKind: () => SuggestionKind$1,
	default: () => __wbg_init$1,
	get_default_lint_config: () => get_default_lint_config$1,
	get_default_lint_config_as_json: () => get_default_lint_config_as_json$1,
	initSync: () => initSync$1,
	setup: () => setup$1,
	to_title_case: () => to_title_case$1
});
/**
* Specifies an English Dialect, often used for linting.
* @enum {0 | 1 | 2 | 3 | 4}
*/
const Dialect$1 = Object.freeze({
	American: 0,
	"0": "American",
	British: 1,
	"1": "British",
	Australian: 2,
	"2": "Australian",
	Canadian: 3,
	"3": "Canadian",
	Indian: 4,
	"4": "Indian"
});
/**
* @enum {0 | 1 | 2}
*/
const Language$1 = Object.freeze({
	Plain: 0,
	"0": "Plain",
	Markdown: 1,
	"1": "Markdown",
	Typst: 2,
	"2": "Typst"
});
/**
* An error found in provided text.
*
* May include zero or more suggestions that may fix the problematic text.
*/
var Lint$1 = class Lint$1 {
	static __wrap(ptr) {
		const obj = Object.create(Lint$1.prototype);
		obj.__wbg_ptr = ptr;
		LintFinalization$1.register(obj, obj.__wbg_ptr, obj);
		return obj;
	}
	static __unwrap(jsValue) {
		if (!(jsValue instanceof Lint$1)) return 0;
		return jsValue.__destroy_into_raw();
	}
	__destroy_into_raw() {
		const ptr = this.__wbg_ptr;
		this.__wbg_ptr = 0;
		LintFinalization$1.unregister(this);
		return ptr;
	}
	free() {
		const ptr = this.__destroy_into_raw();
		wasm$1.__wbg_lint_free(ptr, 0);
	}
	/**
	* @param {string} json
	* @returns {Lint}
	*/
	static from_json(json) {
		const ptr0 = passStringToWasm0$1(json, wasm$1.__wbindgen_malloc, wasm$1.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN$1;
		const ret = wasm$1.lint_from_json(ptr0, len0);
		if (ret[2]) throw takeFromExternrefTable0$1(ret[1]);
		return Lint$1.__wrap(ret[0]);
	}
	/**
	* Get the content of the source material pointed to by [\`Self::span\`]
	* @returns {string}
	*/
	get_problem_text() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm$1.lint_get_problem_text(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0$1(ret[0], ret[1]);
		} finally {
			wasm$1.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* Get a string representing the general category of the lint.
	* @returns {string}
	*/
	lint_kind() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm$1.lint_lint_kind(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0$1(ret[0], ret[1]);
		} finally {
			wasm$1.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* Get a string representing the general category of the lint.
	* @returns {string}
	*/
	lint_kind_pretty() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm$1.lint_lint_kind_pretty(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0$1(ret[0], ret[1]);
		} finally {
			wasm$1.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* Get a description of the error.
	* @returns {string}
	*/
	message() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm$1.lint_message(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0$1(ret[0], ret[1]);
		} finally {
			wasm$1.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* Get a description of the error as HTML.
	* @returns {string}
	*/
	message_html() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm$1.lint_message_html(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0$1(ret[0], ret[1]);
		} finally {
			wasm$1.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* Get the location of the problematic text.
	* @returns {Span}
	*/
	span() {
		const ret = wasm$1.lint_span(this.__wbg_ptr);
		return Span$1.__wrap(ret);
	}
	/**
	* Equivalent to calling \`.length\` on the result of \`suggestions()\`.
	* @returns {number}
	*/
	suggestion_count() {
		return wasm$1.lint_suggestion_count(this.__wbg_ptr) >>> 0;
	}
	/**
	* Get an array of any suggestions that may resolve the issue.
	* @returns {Suggestion[]}
	*/
	suggestions() {
		const ret = wasm$1.lint_suggestions(this.__wbg_ptr);
		var v1 = getArrayJsValueFromWasm0$1(ret[0], ret[1]);
		wasm$1.__wbindgen_free(ret[0], ret[1] * 4, 4);
		return v1;
	}
	/**
	* @returns {string}
	*/
	to_json() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm$1.lint_to_json(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0$1(ret[0], ret[1]);
		} finally {
			wasm$1.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
};
if (Symbol.dispose) Lint$1.prototype[Symbol.dispose] = Lint$1.prototype.free;
var Linter$1 = class Linter$1 {
	static __wrap(ptr) {
		const obj = Object.create(Linter$1.prototype);
		obj.__wbg_ptr = ptr;
		LinterFinalization$1.register(obj, obj.__wbg_ptr, obj);
		return obj;
	}
	__destroy_into_raw() {
		const ptr = this.__wbg_ptr;
		this.__wbg_ptr = 0;
		LinterFinalization$1.unregister(this);
		return ptr;
	}
	free() {
		const ptr = this.__destroy_into_raw();
		wasm$1.__wbg_linter_free(ptr, 0);
	}
	/**
	* Apply a suggestion from a given lint.
	* This action will be logged to the Linter's statistics.
	* @param {string} source_text
	* @param {Lint} lint
	* @param {Suggestion} suggestion
	* @returns {string}
	*/
	apply_suggestion(source_text, lint, suggestion) {
		let deferred3_0;
		let deferred3_1;
		try {
			const ptr0 = passStringToWasm0$1(source_text, wasm$1.__wbindgen_malloc, wasm$1.__wbindgen_realloc);
			const len0 = WASM_VECTOR_LEN$1;
			_assertClass$1(lint, Lint$1);
			_assertClass$1(suggestion, Suggestion$1);
			const ret = wasm$1.linter_apply_suggestion(this.__wbg_ptr, ptr0, len0, lint.__wbg_ptr, suggestion.__wbg_ptr);
			var ptr2 = ret[0];
			var len2 = ret[1];
			if (ret[3]) {
				ptr2 = 0;
				len2 = 0;
				throw takeFromExternrefTable0$1(ret[2]);
			}
			deferred3_0 = ptr2;
			deferred3_1 = len2;
			return getStringFromWasm0$1(ptr2, len2);
		} finally {
			wasm$1.__wbindgen_free(deferred3_0, deferred3_1, 1);
		}
	}
	clear_ignored_lints() {
		wasm$1.linter_clear_ignored_lints(this.__wbg_ptr);
	}
	/**
	* Clear the user dictionary.
	*/
	clear_words() {
		wasm$1.linter_clear_words(this.__wbg_ptr);
	}
	/**
	* Compute the context hash of a given lint.
	* @param {string} source_text
	* @param {Lint} lint
	* @returns {bigint}
	*/
	context_hash(source_text, lint) {
		const ptr0 = passStringToWasm0$1(source_text, wasm$1.__wbindgen_malloc, wasm$1.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN$1;
		_assertClass$1(lint, Lint$1);
		const ret = wasm$1.linter_context_hash(this.__wbg_ptr, ptr0, len0, lint.__wbg_ptr);
		return BigInt.asUintN(64, ret);
	}
	/**
	* Export the linter's ignored lints as a privacy-respecting JSON list of hashes.
	* @returns {string}
	*/
	export_ignored_lints() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm$1.linter_export_ignored_lints(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0$1(ret[0], ret[1]);
		} finally {
			wasm$1.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* Export words from the dictionary.
	* Note: this will only return words previously added by [\`Self::import_words\`].
	* @returns {string[]}
	*/
	export_words() {
		const ret = wasm$1.linter_export_words(this.__wbg_ptr);
		var v1 = getArrayJsValueFromWasm0$1(ret[0], ret[1]);
		wasm$1.__wbindgen_free(ret[0], ret[1] * 4, 4);
		return v1;
	}
	/**
	* @returns {string}
	*/
	generate_stats_file() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm$1.linter_generate_stats_file(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0$1(ret[0], ret[1]);
		} finally {
			wasm$1.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* Get the dialect this struct was constructed for.
	* @returns {Dialect}
	*/
	get_dialect() {
		return wasm$1.linter_get_dialect(this.__wbg_ptr);
	}
	/**
	* @returns {string}
	*/
	get_lint_config_as_json() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm$1.linter_get_lint_config_as_json(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0$1(ret[0], ret[1]);
		} finally {
			wasm$1.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* @returns {any}
	*/
	get_lint_config_as_object() {
		return wasm$1.linter_get_lint_config_as_object(this.__wbg_ptr);
	}
	/**
	* Get a JSON map containing the descriptions of all the linting rules, formatted as Markdown.
	* @returns {string}
	*/
	get_lint_descriptions_as_json() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm$1.linter_get_lint_descriptions_as_json(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0$1(ret[0], ret[1]);
		} finally {
			wasm$1.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* Get a Record containing the descriptions of all the linting rules, formatted as Markdown.
	* @returns {any}
	*/
	get_lint_descriptions_as_object() {
		return wasm$1.linter_get_lint_descriptions_as_object(this.__wbg_ptr);
	}
	/**
	* Get a JSON map containing the descriptions of all the linting rules, formatted as HTML.
	* @returns {string}
	*/
	get_lint_descriptions_html_as_json() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm$1.linter_get_lint_descriptions_html_as_json(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0$1(ret[0], ret[1]);
		} finally {
			wasm$1.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* Get a Record containing the descriptions of all the linting rules, formatted as HTML.
	* @returns {any}
	*/
	get_lint_descriptions_html_as_object() {
		return wasm$1.linter_get_lint_descriptions_html_as_object(this.__wbg_ptr);
	}
	/**
	* @returns {string}
	*/
	get_structured_lint_config_as_json() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm$1.linter_get_structured_lint_config_as_json(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0$1(ret[0], ret[1]);
		} finally {
			wasm$1.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* @returns {any}
	*/
	get_structured_lint_config_as_object() {
		return wasm$1.linter_get_structured_lint_config_as_object(this.__wbg_ptr);
	}
	/**
	* Add a specific context hash to the ignored lints list.
	* @param {BigUint64Array} hashes
	*/
	ignore_hashes(hashes) {
		const ptr0 = passArray64ToWasm0$1(hashes, wasm$1.__wbindgen_malloc);
		const len0 = WASM_VECTOR_LEN$1;
		wasm$1.linter_ignore_hashes(this.__wbg_ptr, ptr0, len0);
	}
	/**
	* @param {string} source_text
	* @param {Lint[]} lints
	*/
	ignore_lints(source_text, lints) {
		const ptr0 = passStringToWasm0$1(source_text, wasm$1.__wbindgen_malloc, wasm$1.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN$1;
		const ptr1 = passArrayJsValueToWasm0$1(lints, wasm$1.__wbindgen_malloc);
		const len1 = WASM_VECTOR_LEN$1;
		wasm$1.linter_ignore_lints(this.__wbg_ptr, ptr0, len0, ptr1, len1);
	}
	/**
	* Import into the linter's ignored lints from a privacy-respecting JSON list of hashes.
	* @param {string} json
	*/
	import_ignored_lints(json) {
		const ptr0 = passStringToWasm0$1(json, wasm$1.__wbindgen_malloc, wasm$1.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN$1;
		const ret = wasm$1.linter_import_ignored_lints(this.__wbg_ptr, ptr0, len0);
		if (ret[1]) throw takeFromExternrefTable0$1(ret[0]);
	}
	/**
	* @param {string} file
	*/
	import_stats_file(file) {
		const ptr0 = passStringToWasm0$1(file, wasm$1.__wbindgen_malloc, wasm$1.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN$1;
		const ret = wasm$1.linter_import_stats_file(this.__wbg_ptr, ptr0, len0);
		if (ret[1]) throw takeFromExternrefTable0$1(ret[0]);
	}
	/**
	* Load a Weirpack from raw bytes, merging its rules into the current linter.
	* Returns test failures if any are found, and does not import in that case.
	* @param {Uint8Array} bytes
	* @returns {any}
	*/
	import_weirpack(bytes) {
		const ptr0 = passArray8ToWasm0$1(bytes, wasm$1.__wbindgen_malloc);
		const len0 = WASM_VECTOR_LEN$1;
		const ret = wasm$1.linter_import_weirpack(this.__wbg_ptr, ptr0, len0);
		if (ret[2]) throw takeFromExternrefTable0$1(ret[1]);
		return takeFromExternrefTable0$1(ret[0]);
	}
	/**
	* Import words into the dictionary.
	* @param {string[]} additional_words
	*/
	import_words(additional_words) {
		const ptr0 = passArrayJsValueToWasm0$1(additional_words, wasm$1.__wbindgen_malloc);
		const len0 = WASM_VECTOR_LEN$1;
		wasm$1.linter_import_words(this.__wbg_ptr, ptr0, len0);
	}
	/**
	* Helper method to quickly check if a plain string is likely intended to be English
	* @param {string} text
	* @returns {boolean}
	*/
	is_likely_english(text) {
		const ptr0 = passStringToWasm0$1(text, wasm$1.__wbindgen_malloc, wasm$1.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN$1;
		return wasm$1.linter_is_likely_english(this.__wbg_ptr, ptr0, len0) !== 0;
	}
	/**
	* Helper method to remove non-English text from a plain English document.
	* @param {string} text
	* @returns {string}
	*/
	isolate_english(text) {
		let deferred2_0;
		let deferred2_1;
		try {
			const ptr0 = passStringToWasm0$1(text, wasm$1.__wbindgen_malloc, wasm$1.__wbindgen_realloc);
			const len0 = WASM_VECTOR_LEN$1;
			const ret = wasm$1.linter_isolate_english(this.__wbg_ptr, ptr0, len0);
			deferred2_0 = ret[0];
			deferred2_1 = ret[1];
			return getStringFromWasm0$1(ret[0], ret[1]);
		} finally {
			wasm$1.__wbindgen_free(deferred2_0, deferred2_1, 1);
		}
	}
	/**
	* Perform the configured linting on the provided text.
	*
	* If the provided regex mask cannot be parsed, this method will return an empty array.
	* @param {string} text
	* @param {Language} language
	* @param {boolean} all_headings
	* @param {string | null | undefined} regex_mask
	* @param {boolean} dedup
	* @param {boolean} isolate_english
	* @returns {Lint[]}
	*/
	lint(text, language, all_headings, regex_mask, dedup, isolate_english) {
		const ptr0 = passStringToWasm0$1(text, wasm$1.__wbindgen_malloc, wasm$1.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN$1;
		var ptr1 = isLikeNone$1(regex_mask) ? 0 : passStringToWasm0$1(regex_mask, wasm$1.__wbindgen_malloc, wasm$1.__wbindgen_realloc);
		var len1 = WASM_VECTOR_LEN$1;
		const ret = wasm$1.linter_lint(this.__wbg_ptr, ptr0, len0, language, all_headings, ptr1, len1, dedup, isolate_english);
		var v3 = getArrayJsValueFromWasm0$1(ret[0], ret[1]);
		wasm$1.__wbindgen_free(ret[0], ret[1] * 4, 4);
		return v3;
	}
	/**
	* Construct a new \`Linter\`.
	* Note that this can mean constructing the curated dictionary, which is the most expensive operation
	* in Harper.
	* @param {Dialect} dialect
	* @returns {Linter}
	*/
	static new(dialect) {
		const ret = wasm$1.linter_new(dialect);
		return Linter$1.__wrap(ret);
	}
	/**
	* @param {string} text
	* @param {Language} language
	* @param {boolean} all_headings
	* @param {string | null | undefined} regex_mask
	* @param {boolean} dedup
	* @param {boolean} isolate_english
	* @returns {OrganizedGroup[]}
	*/
	organized_lints(text, language, all_headings, regex_mask, dedup, isolate_english) {
		const ptr0 = passStringToWasm0$1(text, wasm$1.__wbindgen_malloc, wasm$1.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN$1;
		var ptr1 = isLikeNone$1(regex_mask) ? 0 : passStringToWasm0$1(regex_mask, wasm$1.__wbindgen_malloc, wasm$1.__wbindgen_realloc);
		var len1 = WASM_VECTOR_LEN$1;
		const ret = wasm$1.linter_organized_lints(this.__wbg_ptr, ptr0, len0, language, all_headings, ptr1, len1, dedup, isolate_english);
		var v3 = getArrayJsValueFromWasm0$1(ret[0], ret[1]);
		wasm$1.__wbindgen_free(ret[0], ret[1] * 4, 4);
		return v3;
	}
	/**
	* @param {string} json
	*/
	set_lint_config_from_json(json) {
		const ptr0 = passStringToWasm0$1(json, wasm$1.__wbindgen_malloc, wasm$1.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN$1;
		const ret = wasm$1.linter_set_lint_config_from_json(this.__wbg_ptr, ptr0, len0);
		if (ret[1]) throw takeFromExternrefTable0$1(ret[0]);
	}
	/**
	* @param {any} object
	*/
	set_lint_config_from_object(object) {
		const ret = wasm$1.linter_set_lint_config_from_object(this.__wbg_ptr, object);
		if (ret[1]) throw takeFromExternrefTable0$1(ret[0]);
	}
	/**
	* @param {bigint | null} [start_time]
	* @param {bigint | null} [end_time]
	* @returns {any}
	*/
	summarize_stats(start_time, end_time) {
		return wasm$1.linter_summarize_stats(this.__wbg_ptr, !isLikeNone$1(start_time), isLikeNone$1(start_time) ? BigInt(0) : start_time, !isLikeNone$1(end_time), isLikeNone$1(end_time) ? BigInt(0) : end_time);
	}
};
if (Symbol.dispose) Linter$1.prototype[Symbol.dispose] = Linter$1.prototype.free;
/**
* Used exclusively for [\`Linter::organized_lints\`]
*/
var OrganizedGroup$1 = class OrganizedGroup$1 {
	static __wrap(ptr) {
		const obj = Object.create(OrganizedGroup$1.prototype);
		obj.__wbg_ptr = ptr;
		OrganizedGroupFinalization$1.register(obj, obj.__wbg_ptr, obj);
		return obj;
	}
	__destroy_into_raw() {
		const ptr = this.__wbg_ptr;
		this.__wbg_ptr = 0;
		OrganizedGroupFinalization$1.unregister(this);
		return ptr;
	}
	free() {
		const ptr = this.__destroy_into_raw();
		wasm$1.__wbg_organizedgroup_free(ptr, 0);
	}
	/**
	* @returns {string}
	*/
	get group() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm$1.__wbg_get_organizedgroup_group(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0$1(ret[0], ret[1]);
		} finally {
			wasm$1.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* @returns {Lint[]}
	*/
	get lints() {
		const ret = wasm$1.__wbg_get_organizedgroup_lints(this.__wbg_ptr);
		var v1 = getArrayJsValueFromWasm0$1(ret[0], ret[1]);
		wasm$1.__wbindgen_free(ret[0], ret[1] * 4, 4);
		return v1;
	}
	/**
	* @param {string} arg0
	*/
	set group(arg0) {
		const ptr0 = passStringToWasm0$1(arg0, wasm$1.__wbindgen_malloc, wasm$1.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN$1;
		wasm$1.__wbg_set_organizedgroup_group(this.__wbg_ptr, ptr0, len0);
	}
	/**
	* @param {Lint[]} arg0
	*/
	set lints(arg0) {
		const ptr0 = passArrayJsValueToWasm0$1(arg0, wasm$1.__wbindgen_malloc);
		const len0 = WASM_VECTOR_LEN$1;
		wasm$1.__wbg_set_organizedgroup_lints(this.__wbg_ptr, ptr0, len0);
	}
};
if (Symbol.dispose) OrganizedGroup$1.prototype[Symbol.dispose] = OrganizedGroup$1.prototype.free;
/**
* A struct that represents two character indices in a string: a start and an end.
*/
var Span$1 = class Span$1 {
	static __wrap(ptr) {
		const obj = Object.create(Span$1.prototype);
		obj.__wbg_ptr = ptr;
		SpanFinalization$1.register(obj, obj.__wbg_ptr, obj);
		return obj;
	}
	__destroy_into_raw() {
		const ptr = this.__wbg_ptr;
		this.__wbg_ptr = 0;
		SpanFinalization$1.unregister(this);
		return ptr;
	}
	free() {
		const ptr = this.__destroy_into_raw();
		wasm$1.__wbg_span_free(ptr, 0);
	}
	/**
	* @returns {number}
	*/
	get end() {
		return wasm$1.__wbg_get_span_end(this.__wbg_ptr) >>> 0;
	}
	/**
	* @returns {number}
	*/
	get start() {
		return wasm$1.__wbg_get_span_start(this.__wbg_ptr) >>> 0;
	}
	/**
	* @param {number} arg0
	*/
	set end(arg0) {
		wasm$1.__wbg_set_span_end(this.__wbg_ptr, arg0);
	}
	/**
	* @param {number} arg0
	*/
	set start(arg0) {
		wasm$1.__wbg_set_span_start(this.__wbg_ptr, arg0);
	}
	/**
	* @param {string} json
	* @returns {Span}
	*/
	static from_json(json) {
		const ptr0 = passStringToWasm0$1(json, wasm$1.__wbindgen_malloc, wasm$1.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN$1;
		const ret = wasm$1.span_from_json(ptr0, len0);
		if (ret[2]) throw takeFromExternrefTable0$1(ret[1]);
		return Span$1.__wrap(ret[0]);
	}
	/**
	* @returns {boolean}
	*/
	is_empty() {
		return wasm$1.span_is_empty(this.__wbg_ptr) !== 0;
	}
	/**
	* @returns {number}
	*/
	len() {
		return wasm$1.span_len(this.__wbg_ptr) >>> 0;
	}
	/**
	* @param {number} start
	* @param {number} end
	* @returns {Span}
	*/
	static new(start, end) {
		const ret = wasm$1.span_new(start, end);
		return Span$1.__wrap(ret);
	}
	/**
	* @returns {string}
	*/
	to_json() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm$1.span_to_json(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0$1(ret[0], ret[1]);
		} finally {
			wasm$1.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
};
if (Symbol.dispose) Span$1.prototype[Symbol.dispose] = Span$1.prototype.free;
/**
* A suggestion to fix a Lint.
*/
var Suggestion$1 = class Suggestion$1 {
	static __wrap(ptr) {
		const obj = Object.create(Suggestion$1.prototype);
		obj.__wbg_ptr = ptr;
		SuggestionFinalization$1.register(obj, obj.__wbg_ptr, obj);
		return obj;
	}
	__destroy_into_raw() {
		const ptr = this.__wbg_ptr;
		this.__wbg_ptr = 0;
		SuggestionFinalization$1.unregister(this);
		return ptr;
	}
	free() {
		const ptr = this.__destroy_into_raw();
		wasm$1.__wbg_suggestion_free(ptr, 0);
	}
	/**
	* @param {string} json
	* @returns {Suggestion}
	*/
	static from_json(json) {
		const ptr0 = passStringToWasm0$1(json, wasm$1.__wbindgen_malloc, wasm$1.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN$1;
		const ret = wasm$1.suggestion_from_json(ptr0, len0);
		if (ret[2]) throw takeFromExternrefTable0$1(ret[1]);
		return Suggestion$1.__wrap(ret[0]);
	}
	/**
	* Get the text that is going to replace the problematic section.
	* If [\`Self::kind\`] is \`SuggestionKind::Remove\`, this will return an empty
	* string.
	* @returns {string}
	*/
	get_replacement_text() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm$1.suggestion_get_replacement_text(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0$1(ret[0], ret[1]);
		} finally {
			wasm$1.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* @returns {SuggestionKind}
	*/
	kind() {
		return wasm$1.suggestion_kind(this.__wbg_ptr);
	}
	/**
	* @returns {string}
	*/
	to_json() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm$1.suggestion_to_json(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0$1(ret[0], ret[1]);
		} finally {
			wasm$1.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
};
if (Symbol.dispose) Suggestion$1.prototype[Symbol.dispose] = Suggestion$1.prototype.free;
/**
* Tags the variant of suggestion.
* @enum {0 | 1 | 2}
*/
const SuggestionKind$1 = Object.freeze({
	/**
	* Replace the problematic text.
	*/
	Replace: 0,
	"0": "Replace",
	/**
	* Remove the problematic text.
	*/
	Remove: 1,
	"1": "Remove",
	/**
	* Insert additional text after the error.
	*/
	InsertAfter: 2,
	"2": "InsertAfter"
});
/**
* @returns {any}
*/
function get_default_lint_config$1() {
	return wasm$1.get_default_lint_config();
}
/**
* @returns {string}
*/
function get_default_lint_config_as_json$1() {
	let deferred1_0;
	let deferred1_1;
	try {
		const ret = wasm$1.get_default_lint_config_as_json();
		deferred1_0 = ret[0];
		deferred1_1 = ret[1];
		return getStringFromWasm0$1(ret[0], ret[1]);
	} finally {
		wasm$1.__wbindgen_free(deferred1_0, deferred1_1, 1);
	}
}
/**
* Set up the WebAssembly module's logging.
*/
function setup$1() {
	wasm$1.setup();
}
/**
* @param {string} text
* @returns {string}
*/
function to_title_case$1(text) {
	let deferred2_0;
	let deferred2_1;
	try {
		const ptr0 = passStringToWasm0$1(text, wasm$1.__wbindgen_malloc, wasm$1.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN$1;
		const ret = wasm$1.to_title_case(ptr0, len0);
		deferred2_0 = ret[0];
		deferred2_1 = ret[1];
		return getStringFromWasm0$1(ret[0], ret[1]);
	} finally {
		wasm$1.__wbindgen_free(deferred2_0, deferred2_1, 1);
	}
}
function __wbg_get_imports$1() {
	return {
		__proto__: null,
		"./harper_wasm_slim_bg.js": {
			__proto__: null,
			__wbg_Error_30c8987f7c2ed4e2: function(arg0, arg1) {
				return Error(getStringFromWasm0$1(arg0, arg1));
			},
			__wbg_String_8564e559799eccda: function(arg0, arg1) {
				const ptr1 = passStringToWasm0$1(String(arg1), wasm$1.__wbindgen_malloc, wasm$1.__wbindgen_realloc);
				const len1 = WASM_VECTOR_LEN$1;
				getDataViewMemory0$1().setInt32(arg0 + 4, len1, true);
				getDataViewMemory0$1().setInt32(arg0 + 0, ptr1, true);
			},
			__wbg___wbindgen_boolean_get_5b446f51afd21013: function(arg0) {
				const v = arg0;
				const ret = typeof v === "boolean" ? v : void 0;
				return isLikeNone$1(ret) ? 16777215 : ret ? 1 : 0;
			},
			__wbg___wbindgen_debug_string_4687d8d8c2017d52: function(arg0, arg1) {
				const ptr1 = passStringToWasm0$1(debugString$1(arg1), wasm$1.__wbindgen_malloc, wasm$1.__wbindgen_realloc);
				const len1 = WASM_VECTOR_LEN$1;
				getDataViewMemory0$1().setInt32(arg0 + 4, len1, true);
				getDataViewMemory0$1().setInt32(arg0 + 0, ptr1, true);
			},
			__wbg___wbindgen_is_function_1f9d30630b8b1d3d: function(arg0) {
				return typeof arg0 === "function";
			},
			__wbg___wbindgen_is_object_3c45d4f2dde4e749: function(arg0) {
				const val = arg0;
				return typeof val === "object" && val !== null;
			},
			__wbg___wbindgen_is_string_90b56bc79aad6f6c: function(arg0) {
				return typeof arg0 === "string";
			},
			__wbg___wbindgen_jsval_loose_eq_677f21e468d6b461: function(arg0, arg1) {
				return arg0 == arg1;
			},
			__wbg___wbindgen_number_get_2e0e7dee9f701a71: function(arg0, arg1) {
				const obj = arg1;
				const ret = typeof obj === "number" ? obj : void 0;
				getDataViewMemory0$1().setFloat64(arg0 + 8, isLikeNone$1(ret) ? 0 : ret, true);
				getDataViewMemory0$1().setInt32(arg0 + 0, !isLikeNone$1(ret), true);
			},
			__wbg___wbindgen_string_get_0380ccaa2f57f0d9: function(arg0, arg1) {
				const obj = arg1;
				const ret = typeof obj === "string" ? obj : void 0;
				var ptr1 = isLikeNone$1(ret) ? 0 : passStringToWasm0$1(ret, wasm$1.__wbindgen_malloc, wasm$1.__wbindgen_realloc);
				var len1 = WASM_VECTOR_LEN$1;
				getDataViewMemory0$1().setInt32(arg0 + 4, len1, true);
				getDataViewMemory0$1().setInt32(arg0 + 0, ptr1, true);
			},
			__wbg___wbindgen_throw_41e9ee4f547fc59a: function(arg0, arg1) {
				throw new Error(getStringFromWasm0$1(arg0, arg1));
			},
			__wbg_call_6137034ef55c9d0f: function() {
				return handleError$1(function(arg0, arg1) {
					return arg0.call(arg1);
				}, arguments);
			},
			__wbg_done_b41a1d26cdb37fb6: function(arg0) {
				return arg0.done;
			},
			__wbg_entries_fb6397112b1de25f: function(arg0) {
				return Object.entries(arg0);
			},
			__wbg_error_757e9472f8410341: function(arg0, arg1) {
				let deferred0_0;
				let deferred0_1;
				try {
					deferred0_0 = arg0;
					deferred0_1 = arg1;
					console.error(getStringFromWasm0$1(arg0, arg1));
				} finally {
					wasm$1.__wbindgen_free(deferred0_0, deferred0_1, 1);
				}
			},
			__wbg_getRandomValues_973dabfb0ad1769f: function() {
				return handleError$1(function(arg0, arg1) {
					globalThis.crypto.getRandomValues(getArrayU8FromWasm0$1(arg0, arg1));
				}, arguments);
			},
			__wbg_getRandomValues_a608c4436c19407a: function() {
				return handleError$1(function(arg0, arg1) {
					globalThis.crypto.getRandomValues(getArrayU8FromWasm0$1(arg0, arg1));
				}, arguments);
			},
			__wbg_getTime_f5a55efff2585d5d: function(arg0) {
				return arg0.getTime();
			},
			__wbg_get_658f6698067d9515: function() {
				return handleError$1(function(arg0, arg1) {
					return Reflect.get(arg0, arg1);
				}, arguments);
			},
			__wbg_get_6c896e0571ddae51: function(arg0, arg1) {
				return arg0[arg1 >>> 0];
			},
			__wbg_get_unchecked_288889d017702237: function(arg0, arg1) {
				return arg0[arg1 >>> 0];
			},
			__wbg_instanceof_ArrayBuffer_a99f175873e5d9b8: function(arg0) {
				let result;
				try {
					result = arg0 instanceof ArrayBuffer;
				} catch (_) {
					result = false;
				}
				return result;
			},
			__wbg_instanceof_Uint8Array_828cef2aaacafc31: function(arg0) {
				let result;
				try {
					result = arg0 instanceof Uint8Array;
				} catch (_) {
					result = false;
				}
				return result;
			},
			__wbg_iterator_e3c31c892080e444: function() {
				return Symbol.iterator;
			},
			__wbg_length_7f3c00c40364105e: function(arg0) {
				return arg0.length;
			},
			__wbg_length_d4bdea10311bd9cf: function(arg0) {
				return arg0.length;
			},
			__wbg_lint_new: function(arg0) {
				return Lint$1.__wrap(arg0);
			},
			__wbg_lint_unwrap: function(arg0) {
				return Lint$1.__unwrap(arg0);
			},
			__wbg_log_1f8cbb01c83d06c2: function(arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7) {
				let deferred0_0;
				let deferred0_1;
				try {
					deferred0_0 = arg0;
					deferred0_1 = arg1;
					console.log(getStringFromWasm0$1(arg0, arg1), getStringFromWasm0$1(arg2, arg3), getStringFromWasm0$1(arg4, arg5), getStringFromWasm0$1(arg6, arg7));
				} finally {
					wasm$1.__wbindgen_free(deferred0_0, deferred0_1, 1);
				}
			},
			__wbg_log_a54ca6b45e09078a: function(arg0, arg1) {
				let deferred0_0;
				let deferred0_1;
				try {
					deferred0_0 = arg0;
					deferred0_1 = arg1;
					console.log(getStringFromWasm0$1(arg0, arg1));
				} finally {
					wasm$1.__wbindgen_free(deferred0_0, deferred0_1, 1);
				}
			},
			__wbg_mark_6b7f03786f5e4d61: function(arg0, arg1) {
				performance.mark(getStringFromWasm0$1(arg0, arg1));
			},
			__wbg_measure_0e21b33a1c6e3a29: function() {
				return handleError$1(function(arg0, arg1, arg2, arg3) {
					let deferred0_0;
					let deferred0_1;
					let deferred1_0;
					let deferred1_1;
					try {
						deferred0_0 = arg0;
						deferred0_1 = arg1;
						deferred1_0 = arg2;
						deferred1_1 = arg3;
						performance.measure(getStringFromWasm0$1(arg0, arg1), getStringFromWasm0$1(arg2, arg3));
					} finally {
						wasm$1.__wbindgen_free(deferred0_0, deferred0_1, 1);
						wasm$1.__wbindgen_free(deferred1_0, deferred1_1, 1);
					}
				}, arguments);
			},
			__wbg_new_0_72d020f0c63443d4: function() {
				return /* @__PURE__ */ new Date();
			},
			__wbg_new_1dbf7428bba60a42: function(arg0) {
				return new Uint8Array(arg0);
			},
			__wbg_new_227d7c05414eb861: function() {
				return /* @__PURE__ */ new Error();
			},
			__wbg_new_28744009d011f847: function() {
				return /* @__PURE__ */ new Map();
			},
			__wbg_new_617a8cdb8bb1130e: function() {
				return /* @__PURE__ */ new Object();
			},
			__wbg_new_ee2291f50781bf1d: function() {
				return new Array();
			},
			__wbg_next_33784799010f1bbe: function(arg0) {
				return arg0.next;
			},
			__wbg_next_f4aac29c42af995c: function() {
				return handleError$1(function(arg0) {
					return arg0.next();
				}, arguments);
			},
			__wbg_organizedgroup_new: function(arg0) {
				return OrganizedGroup$1.__wrap(arg0);
			},
			__wbg_prototypesetcall_bc27214492979395: function(arg0, arg1, arg2) {
				Uint8Array.prototype.set.call(getArrayU8FromWasm0$1(arg0, arg1), arg2);
			},
			__wbg_set_6ae97e73113c4f0b: function(arg0, arg1, arg2) {
				return arg0.set(arg1, arg2);
			},
			__wbg_set_6be42768c690e380: function(arg0, arg1, arg2) {
				arg0[arg1] = arg2;
			},
			__wbg_set_bea140a88be9b277: function(arg0, arg1, arg2) {
				arg0[arg1 >>> 0] = arg2;
			},
			__wbg_stack_3b0d974bbf31e44f: function(arg0, arg1) {
				const ret = arg1.stack;
				const ptr1 = passStringToWasm0$1(ret, wasm$1.__wbindgen_malloc, wasm$1.__wbindgen_realloc);
				const len1 = WASM_VECTOR_LEN$1;
				getDataViewMemory0$1().setInt32(arg0 + 4, len1, true);
				getDataViewMemory0$1().setInt32(arg0 + 0, ptr1, true);
			},
			__wbg_suggestion_new: function(arg0) {
				return Suggestion$1.__wrap(arg0);
			},
			__wbg_value_f3c585ee8f5ba40c: function(arg0) {
				return arg0.value;
			},
			__wbindgen_generic_0000000000000001: function(arg0) {
				return arg0;
			},
			__wbindgen_generic_0000000000000002: function(arg0, arg1) {
				return getStringFromWasm0$1(arg0, arg1);
			},
			__wbindgen_init_externref_table: function() {
				const table = wasm$1.__wbindgen_externrefs;
				const offset = table.grow(4);
				table.set(0, void 0);
				table.set(offset + 0, void 0);
				table.set(offset + 1, null);
				table.set(offset + 2, true);
				table.set(offset + 3, false);
			}
		}
	};
}
const LintFinalization$1 = typeof FinalizationRegistry === "undefined" ? {
	register: () => {},
	unregister: () => {}
} : new FinalizationRegistry((ptr) => wasm$1.__wbg_lint_free(ptr, 1));
const LinterFinalization$1 = typeof FinalizationRegistry === "undefined" ? {
	register: () => {},
	unregister: () => {}
} : new FinalizationRegistry((ptr) => wasm$1.__wbg_linter_free(ptr, 1));
const OrganizedGroupFinalization$1 = typeof FinalizationRegistry === "undefined" ? {
	register: () => {},
	unregister: () => {}
} : new FinalizationRegistry((ptr) => wasm$1.__wbg_organizedgroup_free(ptr, 1));
const SpanFinalization$1 = typeof FinalizationRegistry === "undefined" ? {
	register: () => {},
	unregister: () => {}
} : new FinalizationRegistry((ptr) => wasm$1.__wbg_span_free(ptr, 1));
const SuggestionFinalization$1 = typeof FinalizationRegistry === "undefined" ? {
	register: () => {},
	unregister: () => {}
} : new FinalizationRegistry((ptr) => wasm$1.__wbg_suggestion_free(ptr, 1));
function addToExternrefTable0$1(obj) {
	const idx = wasm$1.__externref_table_alloc();
	wasm$1.__wbindgen_externrefs.set(idx, obj);
	return idx;
}
function _assertClass$1(instance, klass) {
	if (!(instance instanceof klass)) throw new Error(\`expected instance of \${klass.name}\`);
}
function debugString$1(val) {
	const type = typeof val;
	if (type == "number" || type == "boolean" || val == null) return \`\${val}\`;
	if (type == "string") return \`"\${val}"\`;
	if (type == "symbol") {
		const description = val.description;
		if (description == null) return "Symbol";
		else return \`Symbol(\${description})\`;
	}
	if (type == "function") {
		const name = val.name;
		if (typeof name == "string" && name.length > 0) return \`Function(\${name})\`;
		else return "Function";
	}
	if (Array.isArray(val)) {
		const length = val.length;
		let debug = "[";
		if (length > 0) debug += debugString$1(val[0]);
		for (let i = 1; i < length; i++) debug += ", " + debugString$1(val[i]);
		debug += "]";
		return debug;
	}
	const builtInMatches = /\\[object ([^\\]]+)\\]/.exec(toString.call(val));
	let className;
	if (builtInMatches && builtInMatches.length > 1) className = builtInMatches[1];
	else return toString.call(val);
	if (className == "Object") try {
		return "Object(" + JSON.stringify(val) + ")";
	} catch (_) {
		return "Object";
	}
	if (val instanceof Error) return \`\${val.name}: \${val.message}\\n\${val.stack}\`;
	return className;
}
function getArrayJsValueFromWasm0$1(ptr, len) {
	ptr = ptr >>> 0;
	const mem = getDataViewMemory0$1();
	const result = [];
	for (let i = ptr; i < ptr + 4 * len; i += 4) result.push(wasm$1.__wbindgen_externrefs.get(mem.getUint32(i, true)));
	wasm$1.__externref_drop_slice(ptr, len);
	return result;
}
function getArrayU8FromWasm0$1(ptr, len) {
	ptr = ptr >>> 0;
	return getUint8ArrayMemory0$1().subarray(ptr / 1, ptr / 1 + len);
}
let cachedBigUint64ArrayMemory0$1 = null;
function getBigUint64ArrayMemory0$1() {
	if (cachedBigUint64ArrayMemory0$1 === null || cachedBigUint64ArrayMemory0$1.byteLength === 0) cachedBigUint64ArrayMemory0$1 = new BigUint64Array(wasm$1.memory.buffer);
	return cachedBigUint64ArrayMemory0$1;
}
let cachedDataViewMemory0$1 = null;
function getDataViewMemory0$1() {
	if (cachedDataViewMemory0$1 === null || cachedDataViewMemory0$1.buffer.detached === true || cachedDataViewMemory0$1.buffer.detached === void 0 && cachedDataViewMemory0$1.buffer !== wasm$1.memory.buffer) cachedDataViewMemory0$1 = new DataView(wasm$1.memory.buffer);
	return cachedDataViewMemory0$1;
}
function getStringFromWasm0$1(ptr, len) {
	return decodeText$1(ptr >>> 0, len);
}
let cachedUint8ArrayMemory0$1 = null;
function getUint8ArrayMemory0$1() {
	if (cachedUint8ArrayMemory0$1 === null || cachedUint8ArrayMemory0$1.byteLength === 0) cachedUint8ArrayMemory0$1 = new Uint8Array(wasm$1.memory.buffer);
	return cachedUint8ArrayMemory0$1;
}
function handleError$1(f, args) {
	try {
		return f.apply(this, args);
	} catch (e) {
		const idx = addToExternrefTable0$1(e);
		wasm$1.__wbindgen_exn_store(idx);
	}
}
function isLikeNone$1(x) {
	return x === void 0 || x === null;
}
function passArray64ToWasm0$1(arg, malloc) {
	const ptr = malloc(arg.length * 8, 8) >>> 0;
	getBigUint64ArrayMemory0$1().set(arg, ptr / 8);
	WASM_VECTOR_LEN$1 = arg.length;
	return ptr;
}
function passArray8ToWasm0$1(arg, malloc) {
	const ptr = malloc(arg.length * 1, 1) >>> 0;
	getUint8ArrayMemory0$1().set(arg, ptr / 1);
	WASM_VECTOR_LEN$1 = arg.length;
	return ptr;
}
function passArrayJsValueToWasm0$1(array, malloc) {
	const ptr = malloc(array.length * 4, 4) >>> 0;
	for (let i = 0; i < array.length; i++) {
		const add = addToExternrefTable0$1(array[i]);
		getDataViewMemory0$1().setUint32(ptr + 4 * i, add, true);
	}
	WASM_VECTOR_LEN$1 = array.length;
	return ptr;
}
function passStringToWasm0$1(arg, malloc, realloc) {
	if (realloc === void 0) {
		const buf = cachedTextEncoder$1.encode(arg);
		const ptr = malloc(buf.length, 1) >>> 0;
		getUint8ArrayMemory0$1().subarray(ptr, ptr + buf.length).set(buf);
		WASM_VECTOR_LEN$1 = buf.length;
		return ptr;
	}
	let len = arg.length;
	let ptr = malloc(len, 1) >>> 0;
	const mem = getUint8ArrayMemory0$1();
	let offset = 0;
	for (; offset < len; offset++) {
		const code = arg.charCodeAt(offset);
		if (code > 127) break;
		mem[ptr + offset] = code;
	}
	if (offset !== len) {
		if (offset !== 0) arg = arg.slice(offset);
		ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
		const view = getUint8ArrayMemory0$1().subarray(ptr + offset, ptr + len);
		const ret = cachedTextEncoder$1.encodeInto(arg, view);
		offset += ret.written;
		ptr = realloc(ptr, len, offset, 1) >>> 0;
	}
	WASM_VECTOR_LEN$1 = offset;
	return ptr;
}
function takeFromExternrefTable0$1(idx) {
	const value = wasm$1.__wbindgen_externrefs.get(idx);
	wasm$1.__externref_table_dealloc(idx);
	return value;
}
let cachedTextDecoder$1 = new TextDecoder("utf-8", {
	ignoreBOM: true,
	fatal: true
});
cachedTextDecoder$1.decode();
const MAX_SAFARI_DECODE_BYTES$1 = 2146435072;
let numBytesDecoded$1 = 0;
function decodeText$1(ptr, len) {
	numBytesDecoded$1 += len;
	if (numBytesDecoded$1 >= MAX_SAFARI_DECODE_BYTES$1) {
		cachedTextDecoder$1 = new TextDecoder("utf-8", {
			ignoreBOM: true,
			fatal: true
		});
		cachedTextDecoder$1.decode();
		numBytesDecoded$1 = len;
	}
	return cachedTextDecoder$1.decode(getUint8ArrayMemory0$1().subarray(ptr, ptr + len));
}
const cachedTextEncoder$1 = new TextEncoder();
if (!("encodeInto" in cachedTextEncoder$1)) cachedTextEncoder$1.encodeInto = function(arg, view) {
	const buf = cachedTextEncoder$1.encode(arg);
	view.set(buf);
	return {
		read: arg.length,
		written: buf.length
	};
};
let WASM_VECTOR_LEN$1 = 0;
let wasm$1;
function __wbg_finalize_init$1(instance, module) {
	wasm$1 = instance.exports;
	cachedBigUint64ArrayMemory0$1 = null;
	cachedDataViewMemory0$1 = null;
	cachedUint8ArrayMemory0$1 = null;
	wasm$1.__wbindgen_start();
	return wasm$1;
}
async function __wbg_load$1(module, imports) {
	if (typeof Response === "function" && module instanceof Response) {
		if (!module.ok) throw new Error(\`failed to fetch Wasm: \${module.status} \${module.statusText} fetching '\${module.url}'\`);
		if (typeof WebAssembly.instantiateStreaming === "function") try {
			return await WebAssembly.instantiateStreaming(module, imports);
		} catch (e) {
			if (expectedResponseType(module.type) && module.headers.get("Content-Type") !== "application/wasm") console.warn("\`WebAssembly.instantiateStreaming\` failed because your server does not serve Wasm with \`application/wasm\` MIME type. Falling back to \`WebAssembly.instantiate\` which is slower. Original error:\\n", e);
			else throw e;
		}
		const bytes = await module.arrayBuffer();
		return await WebAssembly.instantiate(bytes, imports);
	} else {
		const instance = await WebAssembly.instantiate(module, imports);
		if (instance instanceof WebAssembly.Instance) return {
			instance,
			module
		};
		else return instance;
	}
	function expectedResponseType(type) {
		switch (type) {
			case "basic":
			case "cors":
			case "default": return true;
		}
		return false;
	}
}
function initSync$1(module) {
	if (wasm$1 !== void 0) return wasm$1;
	if (module !== void 0) {
		if (Object.getPrototypeOf(module) === Object.prototype) ({module} = module);
		else console.warn("using deprecated parameters for \`initSync()\`; pass a single object instead");
	}
	const imports = __wbg_get_imports$1();
	if (!(module instanceof WebAssembly.Module)) module = new WebAssembly.Module(module);
	return __wbg_finalize_init$1(new WebAssembly.Instance(module, imports), module);
}
async function __wbg_init$1(module_or_path) {
	if (wasm$1 !== void 0) return wasm$1;
	if (module_or_path !== void 0) {
		if (Object.getPrototypeOf(module_or_path) === Object.prototype) ({module_or_path} = module_or_path);
		else console.warn("using deprecated parameters for the initialization function; pass a single object instead");
	}
	if (module_or_path === void 0) module_or_path = new URL();
	const imports = __wbg_get_imports$1();
	if (typeof module_or_path === "string" || typeof Request === "function" && module_or_path instanceof Request || typeof URL === "function" && module_or_path instanceof URL) module_or_path = fetch(module_or_path);
	const { instance, module } = await __wbg_load$1(await module_or_path, imports);
	return __wbg_finalize_init$1(instance, module);
}
// ../../harper-wasm/pkg/harper_wasm.js
var harper_wasm_exports = /* @__PURE__ */ __exportAll({
	Dialect: () => Dialect,
	Language: () => Language,
	Lint: () => Lint,
	Linter: () => Linter,
	OrganizedGroup: () => OrganizedGroup,
	Span: () => Span,
	Suggestion: () => Suggestion,
	SuggestionKind: () => SuggestionKind,
	default: () => __wbg_init,
	get_default_lint_config: () => get_default_lint_config,
	get_default_lint_config_as_json: () => get_default_lint_config_as_json,
	initSync: () => initSync,
	setup: () => setup,
	to_title_case: () => to_title_case
});
/**
* Specifies an English Dialect, often used for linting.
* @enum {0 | 1 | 2 | 3 | 4}
*/
const Dialect = Object.freeze({
	American: 0,
	"0": "American",
	British: 1,
	"1": "British",
	Australian: 2,
	"2": "Australian",
	Canadian: 3,
	"3": "Canadian",
	Indian: 4,
	"4": "Indian"
});
/**
* @enum {0 | 1 | 2}
*/
const Language = Object.freeze({
	Plain: 0,
	"0": "Plain",
	Markdown: 1,
	"1": "Markdown",
	Typst: 2,
	"2": "Typst"
});
/**
* An error found in provided text.
*
* May include zero or more suggestions that may fix the problematic text.
*/
var Lint = class Lint {
	static __wrap(ptr) {
		const obj = Object.create(Lint.prototype);
		obj.__wbg_ptr = ptr;
		LintFinalization.register(obj, obj.__wbg_ptr, obj);
		return obj;
	}
	static __unwrap(jsValue) {
		if (!(jsValue instanceof Lint)) return 0;
		return jsValue.__destroy_into_raw();
	}
	__destroy_into_raw() {
		const ptr = this.__wbg_ptr;
		this.__wbg_ptr = 0;
		LintFinalization.unregister(this);
		return ptr;
	}
	free() {
		const ptr = this.__destroy_into_raw();
		wasm.__wbg_lint_free(ptr, 0);
	}
	/**
	* @param {string} json
	* @returns {Lint}
	*/
	static from_json(json) {
		const ptr0 = passStringToWasm0(json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN;
		const ret = wasm.lint_from_json(ptr0, len0);
		if (ret[2]) throw takeFromExternrefTable0(ret[1]);
		return Lint.__wrap(ret[0]);
	}
	/**
	* Get the content of the source material pointed to by [\`Self::span\`]
	* @returns {string}
	*/
	get_problem_text() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm.lint_get_problem_text(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0(ret[0], ret[1]);
		} finally {
			wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* Get a string representing the general category of the lint.
	* @returns {string}
	*/
	lint_kind() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm.lint_lint_kind(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0(ret[0], ret[1]);
		} finally {
			wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* Get a string representing the general category of the lint.
	* @returns {string}
	*/
	lint_kind_pretty() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm.lint_lint_kind_pretty(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0(ret[0], ret[1]);
		} finally {
			wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* Get a description of the error.
	* @returns {string}
	*/
	message() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm.lint_message(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0(ret[0], ret[1]);
		} finally {
			wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* Get a description of the error as HTML.
	* @returns {string}
	*/
	message_html() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm.lint_message_html(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0(ret[0], ret[1]);
		} finally {
			wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* Get the location of the problematic text.
	* @returns {Span}
	*/
	span() {
		const ret = wasm.lint_span(this.__wbg_ptr);
		return Span.__wrap(ret);
	}
	/**
	* Equivalent to calling \`.length\` on the result of \`suggestions()\`.
	* @returns {number}
	*/
	suggestion_count() {
		return wasm.lint_suggestion_count(this.__wbg_ptr) >>> 0;
	}
	/**
	* Get an array of any suggestions that may resolve the issue.
	* @returns {Suggestion[]}
	*/
	suggestions() {
		const ret = wasm.lint_suggestions(this.__wbg_ptr);
		var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]);
		wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
		return v1;
	}
	/**
	* @returns {string}
	*/
	to_json() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm.lint_to_json(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0(ret[0], ret[1]);
		} finally {
			wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
};
if (Symbol.dispose) Lint.prototype[Symbol.dispose] = Lint.prototype.free;
var Linter = class Linter {
	static __wrap(ptr) {
		const obj = Object.create(Linter.prototype);
		obj.__wbg_ptr = ptr;
		LinterFinalization.register(obj, obj.__wbg_ptr, obj);
		return obj;
	}
	__destroy_into_raw() {
		const ptr = this.__wbg_ptr;
		this.__wbg_ptr = 0;
		LinterFinalization.unregister(this);
		return ptr;
	}
	free() {
		const ptr = this.__destroy_into_raw();
		wasm.__wbg_linter_free(ptr, 0);
	}
	/**
	* Apply a suggestion from a given lint.
	* This action will be logged to the Linter's statistics.
	* @param {string} source_text
	* @param {Lint} lint
	* @param {Suggestion} suggestion
	* @returns {string}
	*/
	apply_suggestion(source_text, lint, suggestion) {
		let deferred3_0;
		let deferred3_1;
		try {
			const ptr0 = passStringToWasm0(source_text, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
			const len0 = WASM_VECTOR_LEN;
			_assertClass(lint, Lint);
			_assertClass(suggestion, Suggestion);
			const ret = wasm.linter_apply_suggestion(this.__wbg_ptr, ptr0, len0, lint.__wbg_ptr, suggestion.__wbg_ptr);
			var ptr2 = ret[0];
			var len2 = ret[1];
			if (ret[3]) {
				ptr2 = 0;
				len2 = 0;
				throw takeFromExternrefTable0(ret[2]);
			}
			deferred3_0 = ptr2;
			deferred3_1 = len2;
			return getStringFromWasm0(ptr2, len2);
		} finally {
			wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
		}
	}
	clear_ignored_lints() {
		wasm.linter_clear_ignored_lints(this.__wbg_ptr);
	}
	/**
	* Clear the user dictionary.
	*/
	clear_words() {
		wasm.linter_clear_words(this.__wbg_ptr);
	}
	/**
	* Compute the context hash of a given lint.
	* @param {string} source_text
	* @param {Lint} lint
	* @returns {bigint}
	*/
	context_hash(source_text, lint) {
		const ptr0 = passStringToWasm0(source_text, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN;
		_assertClass(lint, Lint);
		const ret = wasm.linter_context_hash(this.__wbg_ptr, ptr0, len0, lint.__wbg_ptr);
		return BigInt.asUintN(64, ret);
	}
	/**
	* Export the linter's ignored lints as a privacy-respecting JSON list of hashes.
	* @returns {string}
	*/
	export_ignored_lints() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm.linter_export_ignored_lints(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0(ret[0], ret[1]);
		} finally {
			wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* Export words from the dictionary.
	* Note: this will only return words previously added by [\`Self::import_words\`].
	* @returns {string[]}
	*/
	export_words() {
		const ret = wasm.linter_export_words(this.__wbg_ptr);
		var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]);
		wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
		return v1;
	}
	/**
	* @returns {string}
	*/
	generate_stats_file() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm.linter_generate_stats_file(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0(ret[0], ret[1]);
		} finally {
			wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* Get the dialect this struct was constructed for.
	* @returns {Dialect}
	*/
	get_dialect() {
		return wasm.linter_get_dialect(this.__wbg_ptr);
	}
	/**
	* @returns {string}
	*/
	get_lint_config_as_json() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm.linter_get_lint_config_as_json(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0(ret[0], ret[1]);
		} finally {
			wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* @returns {any}
	*/
	get_lint_config_as_object() {
		return wasm.linter_get_lint_config_as_object(this.__wbg_ptr);
	}
	/**
	* Get a JSON map containing the descriptions of all the linting rules, formatted as Markdown.
	* @returns {string}
	*/
	get_lint_descriptions_as_json() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm.linter_get_lint_descriptions_as_json(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0(ret[0], ret[1]);
		} finally {
			wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* Get a Record containing the descriptions of all the linting rules, formatted as Markdown.
	* @returns {any}
	*/
	get_lint_descriptions_as_object() {
		return wasm.linter_get_lint_descriptions_as_object(this.__wbg_ptr);
	}
	/**
	* Get a JSON map containing the descriptions of all the linting rules, formatted as HTML.
	* @returns {string}
	*/
	get_lint_descriptions_html_as_json() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm.linter_get_lint_descriptions_html_as_json(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0(ret[0], ret[1]);
		} finally {
			wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* Get a Record containing the descriptions of all the linting rules, formatted as HTML.
	* @returns {any}
	*/
	get_lint_descriptions_html_as_object() {
		return wasm.linter_get_lint_descriptions_html_as_object(this.__wbg_ptr);
	}
	/**
	* @returns {string}
	*/
	get_structured_lint_config_as_json() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm.linter_get_structured_lint_config_as_json(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0(ret[0], ret[1]);
		} finally {
			wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* @returns {any}
	*/
	get_structured_lint_config_as_object() {
		return wasm.linter_get_structured_lint_config_as_object(this.__wbg_ptr);
	}
	/**
	* Add a specific context hash to the ignored lints list.
	* @param {BigUint64Array} hashes
	*/
	ignore_hashes(hashes) {
		const ptr0 = passArray64ToWasm0(hashes, wasm.__wbindgen_malloc);
		const len0 = WASM_VECTOR_LEN;
		wasm.linter_ignore_hashes(this.__wbg_ptr, ptr0, len0);
	}
	/**
	* @param {string} source_text
	* @param {Lint[]} lints
	*/
	ignore_lints(source_text, lints) {
		const ptr0 = passStringToWasm0(source_text, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN;
		const ptr1 = passArrayJsValueToWasm0(lints, wasm.__wbindgen_malloc);
		const len1 = WASM_VECTOR_LEN;
		wasm.linter_ignore_lints(this.__wbg_ptr, ptr0, len0, ptr1, len1);
	}
	/**
	* Import into the linter's ignored lints from a privacy-respecting JSON list of hashes.
	* @param {string} json
	*/
	import_ignored_lints(json) {
		const ptr0 = passStringToWasm0(json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN;
		const ret = wasm.linter_import_ignored_lints(this.__wbg_ptr, ptr0, len0);
		if (ret[1]) throw takeFromExternrefTable0(ret[0]);
	}
	/**
	* @param {string} file
	*/
	import_stats_file(file) {
		const ptr0 = passStringToWasm0(file, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN;
		const ret = wasm.linter_import_stats_file(this.__wbg_ptr, ptr0, len0);
		if (ret[1]) throw takeFromExternrefTable0(ret[0]);
	}
	/**
	* Load a Weirpack from raw bytes, merging its rules into the current linter.
	* Returns test failures if any are found, and does not import in that case.
	* @param {Uint8Array} bytes
	* @returns {any}
	*/
	import_weirpack(bytes) {
		const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
		const len0 = WASM_VECTOR_LEN;
		const ret = wasm.linter_import_weirpack(this.__wbg_ptr, ptr0, len0);
		if (ret[2]) throw takeFromExternrefTable0(ret[1]);
		return takeFromExternrefTable0(ret[0]);
	}
	/**
	* Import words into the dictionary.
	* @param {string[]} additional_words
	*/
	import_words(additional_words) {
		const ptr0 = passArrayJsValueToWasm0(additional_words, wasm.__wbindgen_malloc);
		const len0 = WASM_VECTOR_LEN;
		wasm.linter_import_words(this.__wbg_ptr, ptr0, len0);
	}
	/**
	* Helper method to quickly check if a plain string is likely intended to be English
	* @param {string} text
	* @returns {boolean}
	*/
	is_likely_english(text) {
		const ptr0 = passStringToWasm0(text, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN;
		return wasm.linter_is_likely_english(this.__wbg_ptr, ptr0, len0) !== 0;
	}
	/**
	* Helper method to remove non-English text from a plain English document.
	* @param {string} text
	* @returns {string}
	*/
	isolate_english(text) {
		let deferred2_0;
		let deferred2_1;
		try {
			const ptr0 = passStringToWasm0(text, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
			const len0 = WASM_VECTOR_LEN;
			const ret = wasm.linter_isolate_english(this.__wbg_ptr, ptr0, len0);
			deferred2_0 = ret[0];
			deferred2_1 = ret[1];
			return getStringFromWasm0(ret[0], ret[1]);
		} finally {
			wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
		}
	}
	/**
	* Perform the configured linting on the provided text.
	*
	* If the provided regex mask cannot be parsed, this method will return an empty array.
	* @param {string} text
	* @param {Language} language
	* @param {boolean} all_headings
	* @param {string | null | undefined} regex_mask
	* @param {boolean} dedup
	* @param {boolean} isolate_english
	* @returns {Lint[]}
	*/
	lint(text, language, all_headings, regex_mask, dedup, isolate_english) {
		const ptr0 = passStringToWasm0(text, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN;
		var ptr1 = isLikeNone(regex_mask) ? 0 : passStringToWasm0(regex_mask, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
		var len1 = WASM_VECTOR_LEN;
		const ret = wasm.linter_lint(this.__wbg_ptr, ptr0, len0, language, all_headings, ptr1, len1, dedup, isolate_english);
		var v3 = getArrayJsValueFromWasm0(ret[0], ret[1]);
		wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
		return v3;
	}
	/**
	* Construct a new \`Linter\`.
	* Note that this can mean constructing the curated dictionary, which is the most expensive operation
	* in Harper.
	* @param {Dialect} dialect
	* @returns {Linter}
	*/
	static new(dialect) {
		const ret = wasm.linter_new(dialect);
		return Linter.__wrap(ret);
	}
	/**
	* @param {string} text
	* @param {Language} language
	* @param {boolean} all_headings
	* @param {string | null | undefined} regex_mask
	* @param {boolean} dedup
	* @param {boolean} isolate_english
	* @returns {OrganizedGroup[]}
	*/
	organized_lints(text, language, all_headings, regex_mask, dedup, isolate_english) {
		const ptr0 = passStringToWasm0(text, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN;
		var ptr1 = isLikeNone(regex_mask) ? 0 : passStringToWasm0(regex_mask, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
		var len1 = WASM_VECTOR_LEN;
		const ret = wasm.linter_organized_lints(this.__wbg_ptr, ptr0, len0, language, all_headings, ptr1, len1, dedup, isolate_english);
		var v3 = getArrayJsValueFromWasm0(ret[0], ret[1]);
		wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
		return v3;
	}
	/**
	* @param {string} json
	*/
	set_lint_config_from_json(json) {
		const ptr0 = passStringToWasm0(json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN;
		const ret = wasm.linter_set_lint_config_from_json(this.__wbg_ptr, ptr0, len0);
		if (ret[1]) throw takeFromExternrefTable0(ret[0]);
	}
	/**
	* @param {any} object
	*/
	set_lint_config_from_object(object) {
		const ret = wasm.linter_set_lint_config_from_object(this.__wbg_ptr, object);
		if (ret[1]) throw takeFromExternrefTable0(ret[0]);
	}
	/**
	* @param {bigint | null} [start_time]
	* @param {bigint | null} [end_time]
	* @returns {any}
	*/
	summarize_stats(start_time, end_time) {
		return wasm.linter_summarize_stats(this.__wbg_ptr, !isLikeNone(start_time), isLikeNone(start_time) ? BigInt(0) : start_time, !isLikeNone(end_time), isLikeNone(end_time) ? BigInt(0) : end_time);
	}
};
if (Symbol.dispose) Linter.prototype[Symbol.dispose] = Linter.prototype.free;
/**
* Used exclusively for [\`Linter::organized_lints\`]
*/
var OrganizedGroup = class OrganizedGroup {
	static __wrap(ptr) {
		const obj = Object.create(OrganizedGroup.prototype);
		obj.__wbg_ptr = ptr;
		OrganizedGroupFinalization.register(obj, obj.__wbg_ptr, obj);
		return obj;
	}
	__destroy_into_raw() {
		const ptr = this.__wbg_ptr;
		this.__wbg_ptr = 0;
		OrganizedGroupFinalization.unregister(this);
		return ptr;
	}
	free() {
		const ptr = this.__destroy_into_raw();
		wasm.__wbg_organizedgroup_free(ptr, 0);
	}
	/**
	* @returns {string}
	*/
	get group() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm.__wbg_get_organizedgroup_group(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0(ret[0], ret[1]);
		} finally {
			wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* @returns {Lint[]}
	*/
	get lints() {
		const ret = wasm.__wbg_get_organizedgroup_lints(this.__wbg_ptr);
		var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]);
		wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
		return v1;
	}
	/**
	* @param {string} arg0
	*/
	set group(arg0) {
		const ptr0 = passStringToWasm0(arg0, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN;
		wasm.__wbg_set_organizedgroup_group(this.__wbg_ptr, ptr0, len0);
	}
	/**
	* @param {Lint[]} arg0
	*/
	set lints(arg0) {
		const ptr0 = passArrayJsValueToWasm0(arg0, wasm.__wbindgen_malloc);
		const len0 = WASM_VECTOR_LEN;
		wasm.__wbg_set_organizedgroup_lints(this.__wbg_ptr, ptr0, len0);
	}
};
if (Symbol.dispose) OrganizedGroup.prototype[Symbol.dispose] = OrganizedGroup.prototype.free;
/**
* A struct that represents two character indices in a string: a start and an end.
*/
var Span = class Span {
	static __wrap(ptr) {
		const obj = Object.create(Span.prototype);
		obj.__wbg_ptr = ptr;
		SpanFinalization.register(obj, obj.__wbg_ptr, obj);
		return obj;
	}
	__destroy_into_raw() {
		const ptr = this.__wbg_ptr;
		this.__wbg_ptr = 0;
		SpanFinalization.unregister(this);
		return ptr;
	}
	free() {
		const ptr = this.__destroy_into_raw();
		wasm.__wbg_span_free(ptr, 0);
	}
	/**
	* @returns {number}
	*/
	get end() {
		return wasm.__wbg_get_span_end(this.__wbg_ptr) >>> 0;
	}
	/**
	* @returns {number}
	*/
	get start() {
		return wasm.__wbg_get_span_start(this.__wbg_ptr) >>> 0;
	}
	/**
	* @param {number} arg0
	*/
	set end(arg0) {
		wasm.__wbg_set_span_end(this.__wbg_ptr, arg0);
	}
	/**
	* @param {number} arg0
	*/
	set start(arg0) {
		wasm.__wbg_set_span_start(this.__wbg_ptr, arg0);
	}
	/**
	* @param {string} json
	* @returns {Span}
	*/
	static from_json(json) {
		const ptr0 = passStringToWasm0(json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN;
		const ret = wasm.span_from_json(ptr0, len0);
		if (ret[2]) throw takeFromExternrefTable0(ret[1]);
		return Span.__wrap(ret[0]);
	}
	/**
	* @returns {boolean}
	*/
	is_empty() {
		return wasm.span_is_empty(this.__wbg_ptr) !== 0;
	}
	/**
	* @returns {number}
	*/
	len() {
		return wasm.span_len(this.__wbg_ptr) >>> 0;
	}
	/**
	* @param {number} start
	* @param {number} end
	* @returns {Span}
	*/
	static new(start, end) {
		const ret = wasm.span_new(start, end);
		return Span.__wrap(ret);
	}
	/**
	* @returns {string}
	*/
	to_json() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm.span_to_json(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0(ret[0], ret[1]);
		} finally {
			wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
};
if (Symbol.dispose) Span.prototype[Symbol.dispose] = Span.prototype.free;
/**
* A suggestion to fix a Lint.
*/
var Suggestion = class Suggestion {
	static __wrap(ptr) {
		const obj = Object.create(Suggestion.prototype);
		obj.__wbg_ptr = ptr;
		SuggestionFinalization.register(obj, obj.__wbg_ptr, obj);
		return obj;
	}
	__destroy_into_raw() {
		const ptr = this.__wbg_ptr;
		this.__wbg_ptr = 0;
		SuggestionFinalization.unregister(this);
		return ptr;
	}
	free() {
		const ptr = this.__destroy_into_raw();
		wasm.__wbg_suggestion_free(ptr, 0);
	}
	/**
	* @param {string} json
	* @returns {Suggestion}
	*/
	static from_json(json) {
		const ptr0 = passStringToWasm0(json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN;
		const ret = wasm.suggestion_from_json(ptr0, len0);
		if (ret[2]) throw takeFromExternrefTable0(ret[1]);
		return Suggestion.__wrap(ret[0]);
	}
	/**
	* Get the text that is going to replace the problematic section.
	* If [\`Self::kind\`] is \`SuggestionKind::Remove\`, this will return an empty
	* string.
	* @returns {string}
	*/
	get_replacement_text() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm.suggestion_get_replacement_text(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0(ret[0], ret[1]);
		} finally {
			wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
	/**
	* @returns {SuggestionKind}
	*/
	kind() {
		return wasm.suggestion_kind(this.__wbg_ptr);
	}
	/**
	* @returns {string}
	*/
	to_json() {
		let deferred1_0;
		let deferred1_1;
		try {
			const ret = wasm.suggestion_to_json(this.__wbg_ptr);
			deferred1_0 = ret[0];
			deferred1_1 = ret[1];
			return getStringFromWasm0(ret[0], ret[1]);
		} finally {
			wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
		}
	}
};
if (Symbol.dispose) Suggestion.prototype[Symbol.dispose] = Suggestion.prototype.free;
/**
* Tags the variant of suggestion.
* @enum {0 | 1 | 2}
*/
const SuggestionKind = Object.freeze({
	/**
	* Replace the problematic text.
	*/
	Replace: 0,
	"0": "Replace",
	/**
	* Remove the problematic text.
	*/
	Remove: 1,
	"1": "Remove",
	/**
	* Insert additional text after the error.
	*/
	InsertAfter: 2,
	"2": "InsertAfter"
});
/**
* @returns {any}
*/
function get_default_lint_config() {
	return wasm.get_default_lint_config();
}
/**
* @returns {string}
*/
function get_default_lint_config_as_json() {
	let deferred1_0;
	let deferred1_1;
	try {
		const ret = wasm.get_default_lint_config_as_json();
		deferred1_0 = ret[0];
		deferred1_1 = ret[1];
		return getStringFromWasm0(ret[0], ret[1]);
	} finally {
		wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
	}
}
/**
* Set up the WebAssembly module's logging.
*/
function setup() {
	wasm.setup();
}
/**
* @param {string} text
* @returns {string}
*/
function to_title_case(text) {
	let deferred2_0;
	let deferred2_1;
	try {
		const ptr0 = passStringToWasm0(text, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
		const len0 = WASM_VECTOR_LEN;
		const ret = wasm.to_title_case(ptr0, len0);
		deferred2_0 = ret[0];
		deferred2_1 = ret[1];
		return getStringFromWasm0(ret[0], ret[1]);
	} finally {
		wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
	}
}
function __wbg_get_imports() {
	return {
		__proto__: null,
		"./harper_wasm_bg.js": {
			__proto__: null,
			__wbg_Error_30c8987f7c2ed4e2: function(arg0, arg1) {
				return Error(getStringFromWasm0(arg0, arg1));
			},
			__wbg_String_8564e559799eccda: function(arg0, arg1) {
				const ptr1 = passStringToWasm0(String(arg1), wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
				const len1 = WASM_VECTOR_LEN;
				getDataViewMemory0().setInt32(arg0 + 4, len1, true);
				getDataViewMemory0().setInt32(arg0 + 0, ptr1, true);
			},
			__wbg___wbindgen_boolean_get_5b446f51afd21013: function(arg0) {
				const v = arg0;
				const ret = typeof v === "boolean" ? v : void 0;
				return isLikeNone(ret) ? 16777215 : ret ? 1 : 0;
			},
			__wbg___wbindgen_debug_string_4687d8d8c2017d52: function(arg0, arg1) {
				const ptr1 = passStringToWasm0(debugString(arg1), wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
				const len1 = WASM_VECTOR_LEN;
				getDataViewMemory0().setInt32(arg0 + 4, len1, true);
				getDataViewMemory0().setInt32(arg0 + 0, ptr1, true);
			},
			__wbg___wbindgen_is_function_1f9d30630b8b1d3d: function(arg0) {
				return typeof arg0 === "function";
			},
			__wbg___wbindgen_is_object_3c45d4f2dde4e749: function(arg0) {
				const val = arg0;
				return typeof val === "object" && val !== null;
			},
			__wbg___wbindgen_is_string_90b56bc79aad6f6c: function(arg0) {
				return typeof arg0 === "string";
			},
			__wbg___wbindgen_jsval_loose_eq_677f21e468d6b461: function(arg0, arg1) {
				return arg0 == arg1;
			},
			__wbg___wbindgen_number_get_2e0e7dee9f701a71: function(arg0, arg1) {
				const obj = arg1;
				const ret = typeof obj === "number" ? obj : void 0;
				getDataViewMemory0().setFloat64(arg0 + 8, isLikeNone(ret) ? 0 : ret, true);
				getDataViewMemory0().setInt32(arg0 + 0, !isLikeNone(ret), true);
			},
			__wbg___wbindgen_string_get_0380ccaa2f57f0d9: function(arg0, arg1) {
				const obj = arg1;
				const ret = typeof obj === "string" ? obj : void 0;
				var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
				var len1 = WASM_VECTOR_LEN;
				getDataViewMemory0().setInt32(arg0 + 4, len1, true);
				getDataViewMemory0().setInt32(arg0 + 0, ptr1, true);
			},
			__wbg___wbindgen_throw_41e9ee4f547fc59a: function(arg0, arg1) {
				throw new Error(getStringFromWasm0(arg0, arg1));
			},
			__wbg_call_6137034ef55c9d0f: function() {
				return handleError(function(arg0, arg1) {
					return arg0.call(arg1);
				}, arguments);
			},
			__wbg_done_b41a1d26cdb37fb6: function(arg0) {
				return arg0.done;
			},
			__wbg_entries_fb6397112b1de25f: function(arg0) {
				return Object.entries(arg0);
			},
			__wbg_error_757e9472f8410341: function(arg0, arg1) {
				let deferred0_0;
				let deferred0_1;
				try {
					deferred0_0 = arg0;
					deferred0_1 = arg1;
					console.error(getStringFromWasm0(arg0, arg1));
				} finally {
					wasm.__wbindgen_free(deferred0_0, deferred0_1, 1);
				}
			},
			__wbg_getRandomValues_973dabfb0ad1769f: function() {
				return handleError(function(arg0, arg1) {
					globalThis.crypto.getRandomValues(getArrayU8FromWasm0(arg0, arg1));
				}, arguments);
			},
			__wbg_getRandomValues_a608c4436c19407a: function() {
				return handleError(function(arg0, arg1) {
					globalThis.crypto.getRandomValues(getArrayU8FromWasm0(arg0, arg1));
				}, arguments);
			},
			__wbg_getTime_f5a55efff2585d5d: function(arg0) {
				return arg0.getTime();
			},
			__wbg_get_658f6698067d9515: function() {
				return handleError(function(arg0, arg1) {
					return Reflect.get(arg0, arg1);
				}, arguments);
			},
			__wbg_get_6c896e0571ddae51: function(arg0, arg1) {
				return arg0[arg1 >>> 0];
			},
			__wbg_get_unchecked_288889d017702237: function(arg0, arg1) {
				return arg0[arg1 >>> 0];
			},
			__wbg_instanceof_ArrayBuffer_a99f175873e5d9b8: function(arg0) {
				let result;
				try {
					result = arg0 instanceof ArrayBuffer;
				} catch (_) {
					result = false;
				}
				return result;
			},
			__wbg_instanceof_Uint8Array_828cef2aaacafc31: function(arg0) {
				let result;
				try {
					result = arg0 instanceof Uint8Array;
				} catch (_) {
					result = false;
				}
				return result;
			},
			__wbg_iterator_e3c31c892080e444: function() {
				return Symbol.iterator;
			},
			__wbg_length_7f3c00c40364105e: function(arg0) {
				return arg0.length;
			},
			__wbg_length_d4bdea10311bd9cf: function(arg0) {
				return arg0.length;
			},
			__wbg_lint_new: function(arg0) {
				return Lint.__wrap(arg0);
			},
			__wbg_lint_unwrap: function(arg0) {
				return Lint.__unwrap(arg0);
			},
			__wbg_log_1f8cbb01c83d06c2: function(arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7) {
				let deferred0_0;
				let deferred0_1;
				try {
					deferred0_0 = arg0;
					deferred0_1 = arg1;
					console.log(getStringFromWasm0(arg0, arg1), getStringFromWasm0(arg2, arg3), getStringFromWasm0(arg4, arg5), getStringFromWasm0(arg6, arg7));
				} finally {
					wasm.__wbindgen_free(deferred0_0, deferred0_1, 1);
				}
			},
			__wbg_log_a54ca6b45e09078a: function(arg0, arg1) {
				let deferred0_0;
				let deferred0_1;
				try {
					deferred0_0 = arg0;
					deferred0_1 = arg1;
					console.log(getStringFromWasm0(arg0, arg1));
				} finally {
					wasm.__wbindgen_free(deferred0_0, deferred0_1, 1);
				}
			},
			__wbg_mark_6b7f03786f5e4d61: function(arg0, arg1) {
				performance.mark(getStringFromWasm0(arg0, arg1));
			},
			__wbg_measure_0e21b33a1c6e3a29: function() {
				return handleError(function(arg0, arg1, arg2, arg3) {
					let deferred0_0;
					let deferred0_1;
					let deferred1_0;
					let deferred1_1;
					try {
						deferred0_0 = arg0;
						deferred0_1 = arg1;
						deferred1_0 = arg2;
						deferred1_1 = arg3;
						performance.measure(getStringFromWasm0(arg0, arg1), getStringFromWasm0(arg2, arg3));
					} finally {
						wasm.__wbindgen_free(deferred0_0, deferred0_1, 1);
						wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
					}
				}, arguments);
			},
			__wbg_new_0_72d020f0c63443d4: function() {
				return /* @__PURE__ */ new Date();
			},
			__wbg_new_1dbf7428bba60a42: function(arg0) {
				return new Uint8Array(arg0);
			},
			__wbg_new_227d7c05414eb861: function() {
				return /* @__PURE__ */ new Error();
			},
			__wbg_new_28744009d011f847: function() {
				return /* @__PURE__ */ new Map();
			},
			__wbg_new_617a8cdb8bb1130e: function() {
				return /* @__PURE__ */ new Object();
			},
			__wbg_new_ee2291f50781bf1d: function() {
				return new Array();
			},
			__wbg_next_33784799010f1bbe: function(arg0) {
				return arg0.next;
			},
			__wbg_next_f4aac29c42af995c: function() {
				return handleError(function(arg0) {
					return arg0.next();
				}, arguments);
			},
			__wbg_organizedgroup_new: function(arg0) {
				return OrganizedGroup.__wrap(arg0);
			},
			__wbg_prototypesetcall_bc27214492979395: function(arg0, arg1, arg2) {
				Uint8Array.prototype.set.call(getArrayU8FromWasm0(arg0, arg1), arg2);
			},
			__wbg_set_6ae97e73113c4f0b: function(arg0, arg1, arg2) {
				return arg0.set(arg1, arg2);
			},
			__wbg_set_6be42768c690e380: function(arg0, arg1, arg2) {
				arg0[arg1] = arg2;
			},
			__wbg_set_bea140a88be9b277: function(arg0, arg1, arg2) {
				arg0[arg1 >>> 0] = arg2;
			},
			__wbg_stack_3b0d974bbf31e44f: function(arg0, arg1) {
				const ret = arg1.stack;
				const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
				const len1 = WASM_VECTOR_LEN;
				getDataViewMemory0().setInt32(arg0 + 4, len1, true);
				getDataViewMemory0().setInt32(arg0 + 0, ptr1, true);
			},
			__wbg_suggestion_new: function(arg0) {
				return Suggestion.__wrap(arg0);
			},
			__wbg_value_f3c585ee8f5ba40c: function(arg0) {
				return arg0.value;
			},
			__wbindgen_generic_0000000000000001: function(arg0) {
				return arg0;
			},
			__wbindgen_generic_0000000000000002: function(arg0, arg1) {
				return getStringFromWasm0(arg0, arg1);
			},
			__wbindgen_init_externref_table: function() {
				const table = wasm.__wbindgen_externrefs;
				const offset = table.grow(4);
				table.set(0, void 0);
				table.set(offset + 0, void 0);
				table.set(offset + 1, null);
				table.set(offset + 2, true);
				table.set(offset + 3, false);
			}
		}
	};
}
const LintFinalization = typeof FinalizationRegistry === "undefined" ? {
	register: () => {},
	unregister: () => {}
} : new FinalizationRegistry((ptr) => wasm.__wbg_lint_free(ptr, 1));
const LinterFinalization = typeof FinalizationRegistry === "undefined" ? {
	register: () => {},
	unregister: () => {}
} : new FinalizationRegistry((ptr) => wasm.__wbg_linter_free(ptr, 1));
const OrganizedGroupFinalization = typeof FinalizationRegistry === "undefined" ? {
	register: () => {},
	unregister: () => {}
} : new FinalizationRegistry((ptr) => wasm.__wbg_organizedgroup_free(ptr, 1));
const SpanFinalization = typeof FinalizationRegistry === "undefined" ? {
	register: () => {},
	unregister: () => {}
} : new FinalizationRegistry((ptr) => wasm.__wbg_span_free(ptr, 1));
const SuggestionFinalization = typeof FinalizationRegistry === "undefined" ? {
	register: () => {},
	unregister: () => {}
} : new FinalizationRegistry((ptr) => wasm.__wbg_suggestion_free(ptr, 1));
function addToExternrefTable0(obj) {
	const idx = wasm.__externref_table_alloc();
	wasm.__wbindgen_externrefs.set(idx, obj);
	return idx;
}
function _assertClass(instance, klass) {
	if (!(instance instanceof klass)) throw new Error(\`expected instance of \${klass.name}\`);
}
function debugString(val) {
	const type = typeof val;
	if (type == "number" || type == "boolean" || val == null) return \`\${val}\`;
	if (type == "string") return \`"\${val}"\`;
	if (type == "symbol") {
		const description = val.description;
		if (description == null) return "Symbol";
		else return \`Symbol(\${description})\`;
	}
	if (type == "function") {
		const name = val.name;
		if (typeof name == "string" && name.length > 0) return \`Function(\${name})\`;
		else return "Function";
	}
	if (Array.isArray(val)) {
		const length = val.length;
		let debug = "[";
		if (length > 0) debug += debugString(val[0]);
		for (let i = 1; i < length; i++) debug += ", " + debugString(val[i]);
		debug += "]";
		return debug;
	}
	const builtInMatches = /\\[object ([^\\]]+)\\]/.exec(toString.call(val));
	let className;
	if (builtInMatches && builtInMatches.length > 1) className = builtInMatches[1];
	else return toString.call(val);
	if (className == "Object") try {
		return "Object(" + JSON.stringify(val) + ")";
	} catch (_) {
		return "Object";
	}
	if (val instanceof Error) return \`\${val.name}: \${val.message}\\n\${val.stack}\`;
	return className;
}
function getArrayJsValueFromWasm0(ptr, len) {
	ptr = ptr >>> 0;
	const mem = getDataViewMemory0();
	const result = [];
	for (let i = ptr; i < ptr + 4 * len; i += 4) result.push(wasm.__wbindgen_externrefs.get(mem.getUint32(i, true)));
	wasm.__externref_drop_slice(ptr, len);
	return result;
}
function getArrayU8FromWasm0(ptr, len) {
	ptr = ptr >>> 0;
	return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}
let cachedBigUint64ArrayMemory0 = null;
function getBigUint64ArrayMemory0() {
	if (cachedBigUint64ArrayMemory0 === null || cachedBigUint64ArrayMemory0.byteLength === 0) cachedBigUint64ArrayMemory0 = new BigUint64Array(wasm.memory.buffer);
	return cachedBigUint64ArrayMemory0;
}
let cachedDataViewMemory0 = null;
function getDataViewMemory0() {
	if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || cachedDataViewMemory0.buffer.detached === void 0 && cachedDataViewMemory0.buffer !== wasm.memory.buffer) cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
	return cachedDataViewMemory0;
}
function getStringFromWasm0(ptr, len) {
	return decodeText(ptr >>> 0, len);
}
let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
	if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
	return cachedUint8ArrayMemory0;
}
function handleError(f, args) {
	try {
		return f.apply(this, args);
	} catch (e) {
		const idx = addToExternrefTable0(e);
		wasm.__wbindgen_exn_store(idx);
	}
}
function isLikeNone(x) {
	return x === void 0 || x === null;
}
function passArray64ToWasm0(arg, malloc) {
	const ptr = malloc(arg.length * 8, 8) >>> 0;
	getBigUint64ArrayMemory0().set(arg, ptr / 8);
	WASM_VECTOR_LEN = arg.length;
	return ptr;
}
function passArray8ToWasm0(arg, malloc) {
	const ptr = malloc(arg.length * 1, 1) >>> 0;
	getUint8ArrayMemory0().set(arg, ptr / 1);
	WASM_VECTOR_LEN = arg.length;
	return ptr;
}
function passArrayJsValueToWasm0(array, malloc) {
	const ptr = malloc(array.length * 4, 4) >>> 0;
	for (let i = 0; i < array.length; i++) {
		const add = addToExternrefTable0(array[i]);
		getDataViewMemory0().setUint32(ptr + 4 * i, add, true);
	}
	WASM_VECTOR_LEN = array.length;
	return ptr;
}
function passStringToWasm0(arg, malloc, realloc) {
	if (realloc === void 0) {
		const buf = cachedTextEncoder.encode(arg);
		const ptr = malloc(buf.length, 1) >>> 0;
		getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
		WASM_VECTOR_LEN = buf.length;
		return ptr;
	}
	let len = arg.length;
	let ptr = malloc(len, 1) >>> 0;
	const mem = getUint8ArrayMemory0();
	let offset = 0;
	for (; offset < len; offset++) {
		const code = arg.charCodeAt(offset);
		if (code > 127) break;
		mem[ptr + offset] = code;
	}
	if (offset !== len) {
		if (offset !== 0) arg = arg.slice(offset);
		ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
		const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
		const ret = cachedTextEncoder.encodeInto(arg, view);
		offset += ret.written;
		ptr = realloc(ptr, len, offset, 1) >>> 0;
	}
	WASM_VECTOR_LEN = offset;
	return ptr;
}
function takeFromExternrefTable0(idx) {
	const value = wasm.__wbindgen_externrefs.get(idx);
	wasm.__externref_table_dealloc(idx);
	return value;
}
let cachedTextDecoder = new TextDecoder("utf-8", {
	ignoreBOM: true,
	fatal: true
});
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(ptr, len) {
	numBytesDecoded += len;
	if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
		cachedTextDecoder = new TextDecoder("utf-8", {
			ignoreBOM: true,
			fatal: true
		});
		cachedTextDecoder.decode();
		numBytesDecoded = len;
	}
	return cachedTextDecoder.decode(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}
const cachedTextEncoder = new TextEncoder();
if (!("encodeInto" in cachedTextEncoder)) cachedTextEncoder.encodeInto = function(arg, view) {
	const buf = cachedTextEncoder.encode(arg);
	view.set(buf);
	return {
		read: arg.length,
		written: buf.length
	};
};
let WASM_VECTOR_LEN = 0;
let wasm;
function __wbg_finalize_init(instance, module) {
	wasm = instance.exports;
	cachedBigUint64ArrayMemory0 = null;
	cachedDataViewMemory0 = null;
	cachedUint8ArrayMemory0 = null;
	wasm.__wbindgen_start();
	return wasm;
}
async function __wbg_load(module, imports) {
	if (typeof Response === "function" && module instanceof Response) {
		if (!module.ok) throw new Error(\`failed to fetch Wasm: \${module.status} \${module.statusText} fetching '\${module.url}'\`);
		if (typeof WebAssembly.instantiateStreaming === "function") try {
			return await WebAssembly.instantiateStreaming(module, imports);
		} catch (e) {
			if (expectedResponseType(module.type) && module.headers.get("Content-Type") !== "application/wasm") console.warn("\`WebAssembly.instantiateStreaming\` failed because your server does not serve Wasm with \`application/wasm\` MIME type. Falling back to \`WebAssembly.instantiate\` which is slower. Original error:\\n", e);
			else throw e;
		}
		const bytes = await module.arrayBuffer();
		return await WebAssembly.instantiate(bytes, imports);
	} else {
		const instance = await WebAssembly.instantiate(module, imports);
		if (instance instanceof WebAssembly.Instance) return {
			instance,
			module
		};
		else return instance;
	}
	function expectedResponseType(type) {
		switch (type) {
			case "basic":
			case "cors":
			case "default": return true;
		}
		return false;
	}
}
function initSync(module) {
	if (wasm !== void 0) return wasm;
	if (module !== void 0) {
		if (Object.getPrototypeOf(module) === Object.prototype) ({module} = module);
		else console.warn("using deprecated parameters for \`initSync()\`; pass a single object instead");
	}
	const imports = __wbg_get_imports();
	if (!(module instanceof WebAssembly.Module)) module = new WebAssembly.Module(module);
	return __wbg_finalize_init(new WebAssembly.Instance(module, imports), module);
}
async function __wbg_init(module_or_path) {
	if (wasm !== void 0) return wasm;
	if (module_or_path !== void 0) {
		if (Object.getPrototypeOf(module_or_path) === Object.prototype) ({module_or_path} = module_or_path);
		else console.warn("using deprecated parameters for the initialization function; pass a single object instead");
	}
	if (module_or_path === void 0) module_or_path = new URL();
	const imports = __wbg_get_imports();
	if (typeof module_or_path === "string" || typeof Request === "function" && module_or_path instanceof Request || typeof URL === "function" && module_or_path instanceof URL) module_or_path = fetch(module_or_path);
	const { instance, module } = await __wbg_load(await module_or_path, imports);
	return __wbg_finalize_init(instance, module);
}
// ../../node_modules/.pnpm/p-lazy@5.0.0/node_modules/p-lazy/index.js
var PLazy = class PLazy extends Promise {
	#executor;
	#promise;
	constructor(executor) {
		super((resolve) => {
			resolve();
		});
		this.#executor = executor;
	}
	static from(function_) {
		return new PLazy((resolve) => {
			resolve(function_());
		});
	}
	static resolve(value) {
		return new PLazy((resolve) => {
			resolve(value);
		});
	}
	static reject(error) {
		return new PLazy((resolve, reject) => {
			reject(error);
		});
	}
	then(onFulfilled, onRejected) {
		this.#promise ??= new Promise(this.#executor);
		return this.#promise.then(onFulfilled, onRejected);
	}
	catch(onRejected) {
		this.#promise ??= new Promise(this.#executor);
		return this.#promise.catch(onRejected);
	}
	finally(onFinally) {
		this.#promise ??= new Promise(this.#executor);
		return this.#promise.finally(onFinally);
	}
};
// ../../node_modules/.pnpm/mimic-fn@4.0.0/node_modules/mimic-fn/index.js
const copyProperty = (to, from, property, ignoreNonConfigurable) => {
	if (property === "length" || property === "prototype") return;
	if (property === "arguments" || property === "caller") return;
	const toDescriptor = Object.getOwnPropertyDescriptor(to, property);
	const fromDescriptor = Object.getOwnPropertyDescriptor(from, property);
	if (!canCopyProperty(toDescriptor, fromDescriptor) && ignoreNonConfigurable) return;
	Object.defineProperty(to, property, fromDescriptor);
};
const canCopyProperty = function(toDescriptor, fromDescriptor) {
	return toDescriptor === void 0 || toDescriptor.configurable || toDescriptor.writable === fromDescriptor.writable && toDescriptor.enumerable === fromDescriptor.enumerable && toDescriptor.configurable === fromDescriptor.configurable && (toDescriptor.writable || toDescriptor.value === fromDescriptor.value);
};
const changePrototype = (to, from) => {
	const fromPrototype = Object.getPrototypeOf(from);
	if (fromPrototype === Object.getPrototypeOf(to)) return;
	Object.setPrototypeOf(to, fromPrototype);
};
const wrappedToString = (withName, fromBody) => \`/* Wrapped \${withName}*/\\n\${fromBody}\`;
const toStringDescriptor = Object.getOwnPropertyDescriptor(Function.prototype, "toString");
const toStringName = Object.getOwnPropertyDescriptor(Function.prototype.toString, "name");
const changeToString = (to, from, name) => {
	const withName = name === "" ? "" : \`with \${name.trim()}() \`;
	const newToString = wrappedToString.bind(null, withName, from.toString());
	Object.defineProperty(newToString, "name", toStringName);
	Object.defineProperty(to, "toString", {
		...toStringDescriptor,
		value: newToString
	});
};
function mimicFunction(to, from, { ignoreNonConfigurable = false } = {}) {
	const { name } = to;
	for (const property of Reflect.ownKeys(from)) copyProperty(to, from, property, ignoreNonConfigurable);
	changePrototype(to, from);
	changeToString(to, from, name);
	return to;
}
// ../../node_modules/.pnpm/p-memoize@7.1.1/node_modules/p-memoize/dist/index.js
const cacheStore = /* @__PURE__ */ new WeakMap();
/**
[Memoize](https://en.wikipedia.org/wiki/Memoization) functions - An optimization used to speed up consecutive function calls by caching the result of calls with identical input.

@param fn - Function to be memoized.

@example
\`\`\`
import {setTimeout as delay} from 'node:timer/promises';
import pMemoize from 'p-memoize';
import got from 'got';

const memoizedGot = pMemoize(got);

await memoizedGot('https://sindresorhus.com');

// This call is cached
await memoizedGot('https://sindresorhus.com');

await delay(2000);

// This call is not cached as the cache has expired
await memoizedGot('https://sindresorhus.com');
\`\`\`
*/
function pMemoize(fn, { cacheKey = ([firstArgument]) => firstArgument, cache = /* @__PURE__ */ new Map() } = {}) {
	const promiseCache = /* @__PURE__ */ new Map();
	const memoized = function(...arguments_) {
		const key = cacheKey(arguments_);
		if (promiseCache.has(key)) return promiseCache.get(key);
		const promise = (async () => {
			try {
				if (cache && await cache.has(key)) return await cache.get(key);
				const result = await fn.apply(this, arguments_);
				try {
					return result;
				} finally {
					if (cache) await cache.set(key, result);
				}
			} finally {
				promiseCache.delete(key);
			}
		})();
		promiseCache.set(key, promise);
		return promise;
	};
	mimicFunction(memoized, fn, { ignoreNonConfigurable: true });
	cacheStore.set(memoized, cache);
	return memoized;
}
// src/BinaryModule.ts
function inferGlueFlavor(binary) {
	return binary.includes("harper_wasm_slim") ? "slim" : "full";
}
function loadGlue(glueFlavor) {
	if (glueFlavor === "slim") return harper_wasm_slim_exports;
	return harper_wasm_exports;
}
function getDefaultGlueBinary(binary, glueFlavor) {
	if (glueFlavor === "slim") return binary;
	if (binary.includes("harper_wasm_bg.wasm")) return binary.replace("harper_wasm_bg.wasm", "harper_wasm_slim_bg.wasm");
	return null;
}
function getInitInput(binary) {
	if (typeof process !== "undefined" && binary.startsWith("file://")) return import(
		/* webpackIgnore: true */
		/* @vite-ignore */
		"fs"
).then((fs) => new Promise((resolve, reject) => {
		fs.readFile(new URL(binary).pathname, (err, data) => {
			if (err) reject(err);
			resolve(data);
		});
	}));
	return binary;
}
async function loadBinaryUncached(binary, glueFlavor) {
	const exports = loadGlue(glueFlavor);
	const defaultGlueBinary = getDefaultGlueBinary(binary, glueFlavor);
	if (defaultGlueBinary != null) try {
		await __wbg_init$1({ module_or_path: getInitInput(defaultGlueBinary) });
	} catch (err) {
		if (glueFlavor === "slim") throw err;
	}
	await exports.default({ module_or_path: getInitInput(binary) });
	return exports;
}
const loadBinaryByFlavor = {
	full: pMemoize((binary) => loadBinaryUncached(binary, "full")),
	slim: pMemoize((binary) => loadBinaryUncached(binary, "slim"))
};
function loadBinary(binary, glueFlavor) {
	return loadBinaryByFlavor[glueFlavor](binary);
}
/** A wrapper around the underlying WebAssembly module that contains Harper's core code. Used to construct a \`Linter\`, as well as access some miscellaneous other functions. */
var BinaryModuleImpl = class {
	url = "";
	glueFlavor = "full";
	inner = null;
	/** Load a binary from a specified URL. This is the only recommended way to construct this type. */
	static create(url, glueFlavor) {
		const module = new SuperBinaryModule();
		module.url = url;
		module.glueFlavor = glueFlavor ?? inferGlueFlavor(typeof url === "string" ? url : url.href);
		module.inner = PLazy.from(() => loadBinary(typeof module.url === "string" ? module.url : module.url.href, module.glueFlavor));
		return module;
	}
	async getDefaultLintConfigAsJSON() {
		return (await this.inner).get_default_lint_config_as_json();
	}
	async getDefaultLintConfig() {
		return (await this.inner).get_default_lint_config();
	}
	async toTitleCase(text) {
		return (await this.inner).to_title_case(text);
	}
	async setup() {
		(await this.inner).setup();
	}
};
var SuperBinaryModule = class extends BinaryModuleImpl {
	async createLinter(dialect) {
		return (await this.getBinaryModule()).Linter.new(dialect ?? Dialect$1.American);
	}
	async getBinaryModule() {
		return await PLazy.from(() => loadBinary(typeof this.url === "string" ? this.url : this.url.href, this.glueFlavor));
	}
};
// src/LocalLinter.ts
function toWasmLanguage(language) {
	switch (language) {
		case "plaintext": return Language$1.Plain;
		case "typst": return Language$1.Typst;
		case "markdown":
		case void 0: return Language$1.Markdown;
		default:
			console.warn(\`Unknown Harper language '\${String(language)}'; using markdown.\`);
			return Language$1.Markdown;
	}
}
function toWasmLintArgs(text, options) {
	return [
		text,
		toWasmLanguage(options?.language),
		options?.forceAllHeadings ?? false,
		options?.regex_mask,
		options?.dedup ?? true,
		options?.isolateEnglish ?? false
	];
}
/** A Linter that runs in the current JavaScript context (meaning it is allowed to block the event loop).
* See the interface definition for more details. */
var LocalLinter = class {
	binary;
	inner;
	disposed = false;
	constructor(init) {
		this.binary = init.binary;
		this.binary.setup();
		this.inner = this.createInner(init.dialect);
	}
	createInner(dialect) {
		return PLazy.from(async () => {
			await this.binary.setup();
			return this.binary.createLinter(dialect);
		});
	}
	async setup() {
		await this.lint("", { language: "plaintext" });
		const exported = await this.exportIgnoredLints();
		await this.importIgnoredLints(exported);
	}
	async lint(text, options) {
		return (await this.inner).lint(...toWasmLintArgs(text, options));
	}
	async organizedLints(text, options) {
		const lintGroups = (await this.inner).organized_lints(...toWasmLintArgs(text, options));
		const output = {};
		for (const group of lintGroups) {
			output[group.group] = group.lints;
			group.free();
		}
		return output;
	}
	async applySuggestion(text, lint, suggestion) {
		return (await this.inner).apply_suggestion(text, lint, suggestion);
	}
	async isLikelyEnglish(text) {
		return (await this.inner).is_likely_english(text);
	}
	async isolateEnglish(text) {
		return (await this.inner).isolate_english(text);
	}
	async getLintConfig() {
		return (await this.inner).get_lint_config_as_object();
	}
	async getDefaultLintConfigAsJSON() {
		return await this.binary.getDefaultLintConfigAsJSON();
	}
	async getDefaultLintConfig() {
		return await this.binary.getDefaultLintConfig();
	}
	async getStructuredLintConfig() {
		return (await this.inner).get_structured_lint_config_as_object();
	}
	async getStructuredLintConfigJSON() {
		return (await this.inner).get_structured_lint_config_as_json();
	}
	async setLintConfig(config) {
		(await this.inner).set_lint_config_from_object(config);
	}
	async getLintConfigAsJSON() {
		return (await this.inner).get_lint_config_as_json();
	}
	async setLintConfigWithJSON(config) {
		(await this.inner).set_lint_config_from_json(config);
	}
	async toTitleCase(text) {
		return await this.binary.toTitleCase(text);
	}
	async getLintDescriptions() {
		return (await this.inner).get_lint_descriptions_as_object();
	}
	async getLintDescriptionsAsJSON() {
		return (await this.inner).get_lint_descriptions_as_json();
	}
	async getLintDescriptionsHTML() {
		return (await this.inner).get_lint_descriptions_html_as_object();
	}
	async getLintDescriptionsHTMLAsJSON() {
		return (await this.inner).get_lint_descriptions_html_as_json();
	}
	async ignoreLint(source, lint) {
		return await this.ignoreLints(source, [lint]);
	}
	async ignoreLints(source, lints) {
		(await this.inner).ignore_lints(source, lints);
	}
	async ignoreLintHash(hash) {
		(await this.inner).ignore_hashes(new BigUint64Array([hash]));
	}
	async exportIgnoredLints() {
		return (await this.inner).export_ignored_lints();
	}
	async importIgnoredLints(json) {
		(await this.inner).import_ignored_lints(json);
	}
	async contextHash(source, lint) {
		return (await this.inner).context_hash(source, lint);
	}
	async clearIgnoredLints() {
		(await this.inner).clear_ignored_lints();
	}
	async clearWords() {
		return (await this.inner).clear_words();
	}
	async importWords(words) {
		return (await this.inner).import_words(words);
	}
	async exportWords() {
		return (await this.inner).export_words();
	}
	async getDialect() {
		return (await this.inner).get_dialect();
	}
	async setDialect(dialect) {
		const inner = await this.inner;
		if (inner.get_dialect() !== dialect) {
			inner.free();
			this.inner = this.createInner(dialect);
		}
		return Promise.resolve();
	}
	async summarizeStats(start, end) {
		return (await this.inner).summarize_stats(start, end);
	}
	async generateStatsFile() {
		return (await this.inner).generate_stats_file();
	}
	async importStatsFile(statsFile) {
		return (await this.inner).import_stats_file(statsFile);
	}
	/**
	* Load a Weirpack from a Blob.
	*
	* Returns \`undefined\` if tests pass and rules are imported, otherwise returns
	* the Weirpack test failures.
	*/
	async loadWeirpackFromBlob(blob) {
		const bytes = new Uint8Array(await blob.arrayBuffer());
		return this.loadWeirpackFromBytes(bytes);
	}
	/**
	* Load a Weirpack from a byte array.
	*
	* Returns \`undefined\` if tests pass and rules are imported, otherwise returns
	* the Weirpack test failures.
	*/
	async loadWeirpackFromBytes(bytes) {
		const inner = await this.inner;
		const data = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes);
		return inner.import_weirpack(data);
	}
	async dispose() {
		if (this.disposed) return;
		this.disposed = true;
		(await this.inner).free();
	}
};
// src/utils.ts
function assert(condition, message) {
	if (!condition) throw new Error(message ?? "Assertion failed");
}
// src/Serializer.ts
function isSerializedRequest(v) {
	return typeof v === "object" && v !== null && "procName" in v && "args" in v;
}
/** An internal class that helps the \`WorkerLinter\` shuffle data across a messaging channel. */
var Serializer = class {
	binary;
	constructor(binary) {
		this.binary = binary;
		this.binary.setup();
	}
	async serializeArg(arg) {
		const { Lint, Span, Suggestion } = await this.binary.getBinaryModule();
		if (Array.isArray(arg)) return {
			json: JSON.stringify(await Promise.all(arg.map((a) => this.serializeArg(a)))),
			type: "Array"
		};
		const argType = typeof arg;
		switch (argType) {
			case "string":
			case "number":
			case "boolean":
			case "undefined": return {
				json: JSON.stringify(arg),
				type: argType
			};
			case "bigint": return {
				json: arg.toString(),
				type: argType
			};
		}
		if (arg.to_json !== void 0) {
			const json = arg.to_json();
			let type;
			const constructorName = arg.constructor?.name;
			if (arg instanceof Lint || constructorName === "Lint") type = "Lint";
			else if (arg instanceof Suggestion || constructorName === "Suggestion") type = "Suggestion";
			else if (arg instanceof Span || constructorName === "Span") type = "Span";
			if (type === void 0) throw new Error("Unhandled case: type undefined");
			return {
				json,
				type
			};
		}
		if (argType == "object") return {
			json: JSON.stringify(await Promise.all(Object.entries(arg).map(([key, value]) => this.serializeArg([key, value])))),
			type: "object"
		};
		throw new Error(\`Unhandled case: \${arg}\`);
	}
	async serialize(req) {
		return {
			procName: req.procName,
			args: await Promise.all(req.args.map((arg) => this.serializeArg(arg)))
		};
	}
	async deserializeArg(requestArg) {
		const { Lint, Span, Suggestion } = await this.binary.getBinaryModule();
		switch (requestArg.type) {
			case "bigint": return BigInt(requestArg.json);
			case "undefined": return;
			case "boolean":
			case "number":
			case "string": return JSON.parse(requestArg.json);
			case "Suggestion": return Suggestion.from_json(requestArg.json);
			case "Lint": return Lint.from_json(requestArg.json);
			case "Span": return Span.from_json(requestArg.json);
			case "Array": {
				const parsed = JSON.parse(requestArg.json);
				assert(Array.isArray(parsed));
				return await Promise.all(parsed.map((arg) => this.deserializeArg(arg)));
			}
			case "object": {
				const parsed = JSON.parse(requestArg.json);
				return Object.fromEntries(await Promise.all(parsed.map((val) => this.deserializeArg(val))));
			}
			default: throw new Error(\`Unhandled case: \${requestArg.type}\`);
		}
	}
	async deserialize(request) {
		return {
			procName: request.procName,
			args: await Promise.all(request.args.map((arg) => this.deserializeArg(arg)))
		};
	}
};
// src/WorkerLinter/worker.ts
self.postMessage("ready");
self.onmessage = (e) => {
	const [binaryUrl, dialect, glueFlavor] = e.data;
	if (typeof binaryUrl !== "string") throw new TypeError(\`Expected binary to be a string of url but got \${typeof binaryUrl}.\`);
	if (glueFlavor !== void 0 && glueFlavor !== "full" && glueFlavor !== "slim") throw new TypeError(\`Expected glue flavor to be "full" or "slim" but got \${glueFlavor}.\`);
	const binary = SuperBinaryModule.create(binaryUrl, glueFlavor);
	const serializer = new Serializer(binary);
	const linter = new LocalLinter({
		binary,
		dialect
	});
	async function processRequest(v) {
		const { procName, args } = await serializer.deserialize(v);
		if (procName in linter) {
			const res = await linter[procName](...args);
			postMessage(await serializer.serializeArg(res));
		}
	}
	self.onmessage = (e) => {
		if (isSerializedRequest(e.data)) processRequest(e.data);
	};
};
`,Xe=typeof self<"u"&&self.Blob&&new Blob(["URL.revokeObjectURL(import.meta.url);",bt],{type:"text/javascript;charset=utf-8"});function hr(n){let e;try{if(e=Xe&&(self.URL||self.webkitURL).createObjectURL(Xe),!e)throw"";const t=new Worker(e,{type:"module",name:n?.name});return t.addEventListener("error",()=>{(self.URL||self.webkitURL).revokeObjectURL(e)}),t}catch{return new Worker("data:text/javascript;charset=utf-8,"+encodeURIComponent(bt),{type:"module",name:n?.name})}}var Hr=class{binary;serializer;dialect;worker;requestQueue;working=!0;disposed=!1;constructor(n){this.binary=n.binary,this.serializer=new yr(this.binary),this.dialect=n.dialect,this.worker=new hr,this.requestQueue=[],this.worker.onmessage=()=>{this.setupMainEventListeners(),this.worker.postMessage([this.binary.url,this.dialect,fr(this.binary)]),this.working=!1,this.submitRemainingRequests()}}setupMainEventListeners(){this.worker.onmessage=n=>{const{resolve:e}=this.requestQueue.shift();this.serializer.deserializeArg(n.data).then(t=>{e(t),this.working=!1,this.submitRemainingRequests()})},this.worker.onmessageerror=n=>{const{reject:e}=this.requestQueue.shift();e(n.data),this.working=!1,this.submitRemainingRequests()}}setup(){return this.rpc("setup",[])}lint(n,e){return this.rpc("lint",[n,e])}organizedLints(n,e){return this.rpc("organizedLints",[n,e])}applySuggestion(n,e,t){return this.rpc("applySuggestion",[n,e,t])}isLikelyEnglish(n){return this.rpc("isLikelyEnglish",[n])}isolateEnglish(n){return this.rpc("isolateEnglish",[n])}async getLintConfig(){return JSON.parse(await this.getLintConfigAsJSON())}setLintConfig(n){return this.setLintConfigWithJSON(JSON.stringify(n))}getLintConfigAsJSON(){return this.rpc("getLintConfigAsJSON",[])}setLintConfigWithJSON(n){return this.rpc("setLintConfigWithJSON",[n])}toTitleCase(n){return this.rpc("toTitleCase",[n])}getLintDescriptionsAsJSON(){return this.rpc("getLintDescriptionsAsJSON",[])}async getLintDescriptions(){return JSON.parse(await this.getLintDescriptionsAsJSON())}getLintDescriptionsHTMLAsJSON(){return this.rpc("getLintDescriptionsHTMLAsJSON",[])}async getLintDescriptionsHTML(){return JSON.parse(await this.getLintDescriptionsHTMLAsJSON())}getDefaultLintConfigAsJSON(){return this.rpc("getDefaultLintConfigAsJSON",[])}async getDefaultLintConfig(){return JSON.parse(await this.getDefaultLintConfigAsJSON())}async getStructuredLintConfig(){return JSON.parse(await this.getStructuredLintConfigJSON())}getStructuredLintConfigJSON(){return this.rpc("getStructuredLintConfigJSON",[])}async dispose(){this.disposed||(await this.rpc("dispose",[]),this.disposed=!0,this.requestQueue=[],this.worker.terminate())}ignoreLint(n,e){return this.ignoreLints(n,[e])}ignoreLints(n,e){return this.rpc("ignoreLints",[n,e])}ignoreLintHash(n){return this.rpc("ignoreLintHash",[n])}exportIgnoredLints(){return this.rpc("exportIgnoredLints",[])}importIgnoredLints(n){return this.rpc("importIgnoredLints",[n])}contextHash(n,e){return this.rpc("contextHash",[n,e])}clearIgnoredLints(){return this.rpc("clearIgnoredLints",[])}clearWords(){return this.rpc("clearWords",[])}importWords(n){return this.rpc("importWords",[n])}exportWords(){return this.rpc("exportWords",[])}getDialect(){return this.rpc("getDialect",[])}setDialect(n){return this.rpc("setDialect",[n])}summarizeStats(n,e){return this.rpc("summarizeStats",[n,e])}generateStatsFile(){return this.rpc("generateStatsFile",[])}importStatsFile(n){return this.rpc("importStatsFile",[n])}async loadWeirpackFromBlob(n){const e=new Uint8Array(await n.arrayBuffer()),t=Array.from(e);return await this.rpc("loadWeirpackFromBytes",[t])}async loadWeirpackFromBytes(n){const e=Array.from(n);return await this.rpc("loadWeirpackFromBytes",[e])}async rpc(n,e){if(this.disposed)throw new Error("WorkerLinter has been disposed.");return new Promise((t,r)=>{this.requestQueue.push({resolve:t,reject:r,request:{procName:n,args:e}}),this.submitRemainingRequests()})}async submitRemainingRequests(){if(!this.working)if(this.working=!0,this.requestQueue.length>0){const{request:n}=this.requestQueue[0],e=await this.serializer.serialize(n);this.worker.postMessage(e)}else this.working=!1}},F=Uint8Array,Q=Uint16Array,ke=Int32Array,ie=new F([0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0,0,0,0]),ae=new F([0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13,0,0]),xe=new F([16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15]),yt=function(n,e){for(var t=new Q(31),r=0;r<31;++r)t[r]=e+=1<<n[r-1];for(var i=new ke(t[30]),r=1;r<30;++r)for(var a=t[r];a<t[r+1];++a)i[a]=a-t[r]<<5|r;return{b:t,r:i}},ht=yt(ie,2),vt=ht.b,Le=ht.r;vt[28]=258,Le[258]=28;var $t=yt(ae,0),vr=$t.b,Ze=$t.r,We=new Q(32768);for(var A=0;A<32768;++A){var un=(A&43690)>>1|(A&21845)<<1;un=(un&52428)>>2|(un&13107)<<2,un=(un&61680)>>4|(un&3855)<<4,We[A]=((un&65280)>>8|(un&255)<<8)>>1}var ln=(function(n,e,t){for(var r=n.length,i=0,a=new Q(e);i<r;++i)n[i]&&++a[n[i]-1];var o=new Q(e);for(i=1;i<e;++i)o[i]=o[i-1]+a[i-1]<<1;var l;if(t){l=new Q(1<<e);var c=15-e;for(i=0;i<r;++i)if(n[i])for(var u=i<<4|n[i],f=e-n[i],g=o[n[i]-1]++<<f,d=g|(1<<f)-1;g<=d;++g)l[We[g]>>c]=u}else for(l=new Q(r),i=0;i<r;++i)n[i]&&(l[i]=We[o[n[i]-1]++]>>15-n[i]);return l}),dn=new F(288);for(var A=0;A<144;++A)dn[A]=8;for(var A=144;A<256;++A)dn[A]=9;for(var A=256;A<280;++A)dn[A]=7;for(var A=280;A<288;++A)dn[A]=8;var Bn=new F(32);for(var A=0;A<32;++A)Bn[A]=5;var $r=ln(dn,9,0),Sr=ln(dn,9,1),jr=ln(Bn,5,0),Ar=ln(Bn,5,1),fe=function(n){for(var e=n[0],t=1;t<n.length;++t)n[t]>e&&(e=n[t]);return e},en=function(n,e,t){var r=e/8|0;return(n[r]|n[r+1]<<8)>>(e&7)&t},ue=function(n,e){var t=e/8|0;return(n[t]|n[t+1]<<8|n[t+2]<<16)>>(e&7)},Re=function(n){return(n+7)/8|0},Pn=function(n,e,t){return(e==null||e<0)&&(e=0),(t==null||t>n.length)&&(t=n.length),new F(n.subarray(e,t))},xr=["unexpected EOF","invalid block type","invalid length/literal","invalid distance","stream finished","no stream handler",,"no callback","invalid UTF-8 data","extra field too long","date not in range 1980-2099","filename too long","stream finishing","invalid zip data"],B=function(n,e,t){var r=new Error(e||xr[n]);if(r.code=n,Error.captureStackTrace&&Error.captureStackTrace(r,B),!t)throw r;return r},Lr=function(n,e,t,r){var i=n.length,a=r?r.length:0;if(!i||e.f&&!e.l)return t||new F(0);var o=!t,l=o||e.i!=2,c=e.i;o&&(t=new F(i*3));var u=function(Tn){var vn=t.length;if(Tn>vn){var $n=new F(Math.max(vn*2,Tn));$n.set(t),t=$n}},f=e.f||0,g=e.p||0,d=e.b||0,w=e.l,S=e.d,$=e.m,j=e.n,P=i*8;do{if(!w){f=en(n,g,1);var V=en(n,g+1,3);if(g+=3,V)if(V==1)w=Sr,S=Ar,$=9,j=5;else if(V==2){var R=en(n,g,31)+257,E=en(n,g+10,15)+4,m=R+en(n,g+5,31)+1;g+=14;for(var p=new F(m),N=new F(19),z=0;z<E;++z)N[xe[z]]=en(n,g+z*3,7);g+=E*3;for(var I=fe(N),fn=(1<<I)-1,q=ln(N,I,1),z=0;z<m;){var J=q[en(n,g,fn)];g+=J&15;var W=J>>4;if(W<16)p[z++]=W;else{var D=0,x=0;for(W==16?(x=3+en(n,g,3),g+=2,D=p[z-1]):W==17?(x=3+en(n,g,7),g+=3):W==18&&(x=11+en(n,g,127),g+=7);x--;)p[z++]=D}}var G=p.subarray(0,R),C=p.subarray(R);$=fe(G),j=fe(C),w=ln(G,$,1),S=ln(C,j,1)}else B(1);else{var W=Re(g)+4,T=n[W-4]|n[W-3]<<8,k=W+T;if(k>i){c&&B(0);break}l&&u(d+T),t.set(n.subarray(W,k),d),e.b=d+=T,e.p=g=k*8,e.f=f;continue}if(g>P){c&&B(0);break}}l&&u(d+131072);for(var Ln=(1<<$)-1,Y=(1<<j)-1,gn=g;;gn=g){var D=w[ue(n,g)&Ln],H=D>>4;if(g+=D&15,g>P){c&&B(0);break}if(D||B(2),H<256)t[d++]=H;else if(H==256){gn=g,w=null;break}else{var K=H-254;if(H>264){var z=H-257,L=ie[z];K=en(n,g,(1<<L)-1)+vt[z],g+=L}var tn=S[ue(n,g)&Y],yn=tn>>4;tn||B(3),g+=tn&15;var C=vr[yn];if(yn>3){var L=ae[yn];C+=ue(n,g)&(1<<L)-1,g+=L}if(g>P){c&&B(0);break}l&&u(d+131072);var hn=d+K;if(d<C){var Wn=a-C,Jn=Math.min(C,hn);for(Wn+d<0&&B(3);d<Jn;++d)t[d]=r[Wn+d]}for(;d<hn;++d)t[d]=t[d-C]}}e.l=w,e.p=gn,e.b=d,e.f=f,w&&(f=1,e.m=$,e.d=S,e.n=j)}while(!f);return d!=t.length&&o?Pn(t,0,d):t.subarray(0,d)},cn=function(n,e,t){t<<=e&7;var r=e/8|0;n[r]|=t,n[r+1]|=t>>8},En=function(n,e,t){t<<=e&7;var r=e/8|0;n[r]|=t,n[r+1]|=t>>8,n[r+2]|=t>>16},de=function(n,e){for(var t=[],r=0;r<n.length;++r)n[r]&&t.push({s:r,f:n[r]});var i=t.length,a=t.slice();if(!i)return{t:jt,l:0};if(i==1){var o=new F(t[0].s+1);return o[t[0].s]=1,{t:o,l:1}}t.sort(function(k,R){return k.f-R.f}),t.push({s:-1,f:25001});var l=t[0],c=t[1],u=0,f=1,g=2;for(t[0]={s:-1,f:l.f+c.f,l,r:c};f!=i-1;)l=t[t[u].f<t[g].f?u++:g++],c=t[u!=f&&t[u].f<t[g].f?u++:g++],t[f++]={s:-1,f:l.f+c.f,l,r:c};for(var d=a[0].s,r=1;r<i;++r)a[r].s>d&&(d=a[r].s);var w=new Q(d+1),S=Te(t[f-1],w,0);if(S>e){var r=0,$=0,j=S-e,P=1<<j;for(a.sort(function(R,E){return w[E.s]-w[R.s]||R.f-E.f});r<i;++r){var V=a[r].s;if(w[V]>e)$+=P-(1<<S-w[V]),w[V]=e;else break}for($>>=j;$>0;){var W=a[r].s;w[W]<e?$-=1<<e-w[W]++-1:++r}for(;r>=0&&$;--r){var T=a[r].s;w[T]==e&&(--w[T],++$)}S=e}return{t:new F(w),l:S}},Te=function(n,e,t){return n.s==-1?Math.max(Te(n.l,e,t+1),Te(n.r,e,t+1)):e[n.s]=t},nt=function(n){for(var e=n.length;e&&!n[--e];);for(var t=new Q(++e),r=0,i=n[0],a=1,o=function(c){t[r++]=c},l=1;l<=e;++l)if(n[l]==i&&l!=e)++a;else{if(!i&&a>2){for(;a>138;a-=138)o(32754);a>2&&(o(a>10?a-11<<5|28690:a-3<<5|12305),a=0)}else if(a>3){for(o(i),--a;a>6;a-=6)o(8304);a>2&&(o(a-3<<5|8208),a=0)}for(;a--;)o(i);a=1,i=n[l]}return{c:t.subarray(0,r),n:e}},On=function(n,e){for(var t=0,r=0;r<e.length;++r)t+=n[r]*e[r];return t},St=function(n,e,t){var r=t.length,i=Re(e+2);n[i]=r&255,n[i+1]=r>>8,n[i+2]=n[i]^255,n[i+3]=n[i+1]^255;for(var a=0;a<r;++a)n[i+a+4]=t[a];return(i+4+r)*8},et=function(n,e,t,r,i,a,o,l,c,u,f){cn(e,f++,t),++i[256];for(var g=de(i,15),d=g.t,w=g.l,S=de(a,15),$=S.t,j=S.l,P=nt(d),V=P.c,W=P.n,T=nt($),k=T.c,R=T.n,E=new Q(19),m=0;m<V.length;++m)++E[V[m]&31];for(var m=0;m<k.length;++m)++E[k[m]&31];for(var p=de(E,7),N=p.t,z=p.l,I=19;I>4&&!N[xe[I-1]];--I);var fn=u+5<<3,q=On(i,dn)+On(a,Bn)+o,J=On(i,d)+On(a,$)+o+14+3*I+On(E,N)+2*E[16]+3*E[17]+7*E[18];if(c>=0&&fn<=q&&fn<=J)return St(e,f,n.subarray(c,c+u));var D,x,G,C;if(cn(e,f,1+(J<q)),f+=2,J<q){D=ln(d,w,0),x=d,G=ln($,j,0),C=$;var Ln=ln(N,z,0);cn(e,f,W-257),cn(e,f+5,R-1),cn(e,f+10,I-4),f+=14;for(var m=0;m<I;++m)cn(e,f+3*m,N[xe[m]]);f+=3*I;for(var Y=[V,k],gn=0;gn<2;++gn)for(var H=Y[gn],m=0;m<H.length;++m){var K=H[m]&31;cn(e,f,Ln[K]),f+=N[K],K>15&&(cn(e,f,H[m]>>5&127),f+=H[m]>>12)}}else D=$r,x=dn,G=jr,C=Bn;for(var m=0;m<l;++m){var L=r[m];if(L>255){var K=L>>18&31;En(e,f,D[K+257]),f+=x[K+257],K>7&&(cn(e,f,L>>23&31),f+=ie[K]);var tn=L&31;En(e,f,G[tn]),f+=C[tn],tn>3&&(En(e,f,L>>5&8191),f+=ae[tn])}else En(e,f,D[L]),f+=x[L]}return En(e,f,D[256]),f+x[256]},Wr=new ke([65540,131080,131088,131104,262176,1048704,1048832,2114560,2117632]),jt=new F(0),Tr=function(n,e,t,r,i,a){var o=a.z||n.length,l=new F(r+o+5*(1+Math.ceil(o/7e3))+i),c=l.subarray(r,l.length-i),u=a.l,f=(a.r||0)&7;if(e){f&&(c[0]=a.r>>3);for(var g=Wr[e-1],d=g>>13,w=g&8191,S=(1<<t)-1,$=a.p||new Q(32768),j=a.h||new Q(S+1),P=Math.ceil(t/3),V=2*P,W=function($n){return(n[$n]^n[$n+1]<<P^n[$n+2]<<V)&S},T=new ke(25e3),k=new Q(288),R=new Q(32),E=0,m=0,p=a.i||0,N=0,z=a.w||0,I=0;p+2<o;++p){var fn=W(p),q=p&32767,J=j[fn];if($[q]=J,j[fn]=q,z<=p){var D=o-p;if((E>7e3||N>24576)&&(D>423||!u)){f=et(n,c,0,T,k,R,m,N,I,p-I,f),N=E=m=0,I=p;for(var x=0;x<286;++x)k[x]=0;for(var x=0;x<30;++x)R[x]=0}var G=2,C=0,Ln=w,Y=q-J&32767;if(D>2&&fn==W(p-Y))for(var gn=Math.min(d,D)-1,H=Math.min(32767,p),K=Math.min(258,D);Y<=H&&--Ln&&q!=J;){if(n[p+G]==n[p+G-Y]){for(var L=0;L<K&&n[p+L]==n[p+L-Y];++L);if(L>G){if(G=L,C=Y,L>gn)break;for(var tn=Math.min(Y,L-2),yn=0,x=0;x<tn;++x){var hn=p-Y+x&32767,Wn=hn-$[hn]&32767;Wn>yn&&(yn=Wn,J=hn)}}}q=J,J=$[q],Y+=q-J&32767}if(C){T[N++]=268435456|Le[G]<<18|Ze[C];var Jn=Le[G]&31,Tn=Ze[C]&31;m+=ie[Jn]+ae[Tn],++k[257+Jn],++R[Tn],z=p+G,++E}else T[N++]=n[p],++k[n[p]]}}for(p=Math.max(p,z);p<o;++p)T[N++]=n[p],++k[n[p]];f=et(n,c,u,T,k,R,m,N,I,p-I,f),u||(a.r=f&7|c[f/8|0]<<3,f-=7,a.h=j,a.p=$,a.i=p,a.w=z)}else{for(var p=a.w||0;p<o+u;p+=65535){var vn=p+65535;vn>=o&&(c[f/8|0]=u,vn=o),f=St(c,f+1,n.subarray(p,vn))}a.i=o}return Pn(l,0,r+Re(f)+i)},Er=(function(){for(var n=new Int32Array(256),e=0;e<256;++e){for(var t=e,r=9;--r;)t=(t&1&&-306674912)^t>>>1;n[e]=t}return n})(),Or=function(){var n=-1;return{p:function(e){for(var t=n,r=0;r<e.length;++r)t=Er[t&255^e[r]]^t>>>8;n=t},d:function(){return~n}}},Mr=function(n,e,t,r,i){if(!i&&(i={l:1},e.dictionary)){var a=e.dictionary.subarray(-32768),o=new F(a.length+n.length);o.set(a),o.set(n,a.length),n=o,i.w=a.length}return Tr(n,e.level==null?6:e.level,e.mem==null?i.l?Math.ceil(Math.max(8,Math.min(13,Math.log(n.length)))*1.5):20:12+e.mem,t,r,i)},At=function(n,e){var t={};for(var r in n)t[r]=n[r];for(var r in e)t[r]=e[r];return t},on=function(n,e){return n[e]|n[e+1]<<8},nn=function(n,e){return(n[e]|n[e+1]<<8|n[e+2]<<16|n[e+3]<<24)>>>0},pe=function(n,e){return nn(n,e)+nn(n,e+4)*4294967296},U=function(n,e,t){for(;t;++e)n[e]=t,t>>>=8};function Fr(n,e){return Mr(n,e||{},0,0)}function zr(n,e){return Lr(n,{i:2},e&&e.out,e&&e.dictionary)}var xt=function(n,e,t,r){for(var i in n){var a=n[i],o=e+i,l=r;Array.isArray(a)&&(l=At(r,a[1]),a=a[0]),ArrayBuffer.isView(a)?t[o]=[a,l]:(t[o+="/"]=[new F(0),l],xt(a,o,t,r))}},tt=typeof TextEncoder<"u"&&new TextEncoder,Ee=typeof TextDecoder<"u"&&new TextDecoder;try{Ee.decode(jt,{stream:!0})}catch{}var kr=function(n){for(var e="",t=0;;){var r=n[t++],i=(r>127)+(r>223)+(r>239);if(t+i>n.length)return{s:e,r:Pn(n,t-1)};i?i==3?(r=((r&15)<<18|(n[t++]&63)<<12|(n[t++]&63)<<6|n[t++]&63)-65536,e+=String.fromCharCode(55296|r>>10,56320|r&1023)):i&1?e+=String.fromCharCode((r&31)<<6|n[t++]&63):e+=String.fromCharCode((r&15)<<12|(n[t++]&63)<<6|n[t++]&63):e+=String.fromCharCode(r)}};function Oe(n,e){var t;if(tt)return tt.encode(n);for(var r=n.length,i=new F(n.length+(n.length>>1)),a=0,o=function(u){i[a++]=u},t=0;t<r;++t){if(a+5>i.length){var l=new F(a+8+(r-t<<1));l.set(i),i=l}var c=n.charCodeAt(t);c<128||e?o(c):c<2048?(o(192|c>>6),o(128|c&63)):c>55295&&c<57344?(c=65536+(c&1047552)|n.charCodeAt(++t)&1023,o(240|c>>18),o(128|c>>12&63),o(128|c>>6&63),o(128|c&63)):(o(224|c>>12),o(128|c>>6&63),o(128|c&63))}return Pn(i,0,a)}function Me(n,e){if(e){for(var t="",r=0;r<n.length;r+=16384)t+=String.fromCharCode.apply(null,n.subarray(r,r+16384));return t}else{if(Ee)return Ee.decode(n);var i=kr(n),a=i.s,t=i.r;return t.length&&B(8),a}}var Rr=function(n,e){return e+30+on(n,e+26)+on(n,e+28)},Nr=function(n,e,t){var r=on(n,e+28),i=on(n,e+30),a=Me(n.subarray(e+46,e+46+r),!(on(n,e+8)&2048)),o=e+46+r,l=Dr(n,o,i,t,nn(n,e+20),nn(n,e+24),nn(n,e+42)),c=l[0],u=l[1],f=l[2];return[on(n,e+10),c,u,a,o+i+on(n,e+32),f]},Dr=function(n,e,t,r,i,a,o){var l=i==4294967295,c=a==4294967295,u=o==4294967295,f=e+t,g=l+c+u;if(r&&g){for(;e+4<f;e+=4+on(n,e+2))if(on(n,e)==1)return[l?pe(n,e+4+8*c):i,c?pe(n,e+4):a,u?pe(n,e+4+8*(c+l)):o,1];r<2&&B(13)}return[i,a,o,0]},Fe=function(n){var e=0;if(n)for(var t in n){var r=n[t].length;r>65535&&B(9),e+=r+4}return e},rt=function(n,e,t,r,i,a,o,l){var c=r.length,u=t.extra,f=l&&l.length,g=Fe(u);U(n,e,o!=null?33639248:67324752),e+=4,o!=null&&(n[e++]=20,n[e++]=t.os),n[e]=20,e+=2,n[e++]=t.flag<<1|(a<0&&8),n[e++]=i&&8,n[e++]=t.compression&255,n[e++]=t.compression>>8;var d=new Date(t.mtime==null?Date.now():t.mtime),w=d.getFullYear()-1980;if((w<0||w>119)&&B(10),U(n,e,w<<25|d.getMonth()+1<<21|d.getDate()<<16|d.getHours()<<11|d.getMinutes()<<5|d.getSeconds()>>1),e+=4,a!=-1&&(U(n,e,t.crc),U(n,e+4,a<0?-a-2:a),U(n,e+8,t.size)),U(n,e+12,c),U(n,e+14,g),e+=16,o!=null&&(U(n,e,f),U(n,e+6,t.attrs),U(n,e+10,o),e+=14),n.set(r,e),e+=c,g)for(var S in u){var $=u[S],j=$.length;U(n,e,+S),U(n,e+2,j),n.set($,e+4),e+=4+j}return f&&(n.set(l,e),e+=f),e},Cr=function(n,e,t,r,i){U(n,e,101010256),U(n,e+8,t),U(n,e+10,t),U(n,e+12,r),U(n,e+16,i)};function Ur(n,e){e||(e={});var t={},r=[];xt(n,"",t,e);var i=0,a=0;for(var o in t){var l=t[o],c=l[0],u=l[1],f=u.level==0?0:8,g=Oe(o),d=g.length,w=u.comment,S=w&&Oe(w),$=S&&S.length,j=Fe(u.extra);d>65535&&B(11);var P=f?Fr(c,u):c,V=P.length,W=Or();W.p(c),r.push(At(u,{size:c.length,crc:W.d(),c:P,f:g,m:S,u:d!=o.length||S&&w.length!=$,o:i,compression:f})),i+=30+d+j+V,a+=76+2*(d+j)+($||0)+V}for(var T=new F(a+22),k=i,R=a-i,E=0;E<r.length;++E){var g=r[E];rt(T,g.o,g,g.f,g.u,g.c.length);var m=30+g.f.length+Fe(g.extra);T.set(g.c,g.o+m),rt(T,i,g,g.f,g.u,g.c.length,g.o,g.m),i+=16+m+(g.m?g.m.length:0)}return Cr(T,i,r.length,R,k),T}function Vr(n,e){for(var t={},r=n.length-22;nn(n,r)!=101010256;--r)(!r||n.length-r>65558)&&B(13);var i=on(n,r+8);if(!i)return{};var a=nn(n,r+16),o=nn(n,r-20)==117853008;if(o){var l=nn(n,r-12);o=nn(n,l)==101075792,o&&(i=nn(n,l+32),a=nn(n,l+48))}for(var c=0;c<i;++c){var u=Nr(n,a,o),f=u[0],g=u[1],d=u[2],w=u[3],S=u[4],$=u[5],j=Rr(n,$);a=S,f?f==8?t[w]=zr(n.subarray(j,j+g),{out:new F(d)}):B(14,"unknown compression type "+f):t[w]=Pn(n,j,j+g)}return t}var Zn="manifest.json";function Kr(n){if(!n.has(Zn))throw new Error("Weirpack is missing manifest.json");const e={};for(const[t,r]of n.entries())e[t]=Oe(r);return Ur(e,{level:6})}function Qr(n){const e=Vr(n),t=e[Zn];if(!t)throw new Error("Weirpack is missing manifest.json");const r=Me(t),i=JSON.parse(r),a=new Map;a.set(Zn,r);const o=Object.keys(e);o.sort();for(const l of o){const c=e[l];!c||l===Zn||a.set(l,Me(c))}return{manifest:i,files:a}}export{at as Dialect,qr as LocalLinter,Tt as SuggestionKind,Hr as WorkerLinter,Gr as createBinaryModuleFromUrl,Kr as packWeirpackFiles,Qr as unpackWeirpackBytes};
