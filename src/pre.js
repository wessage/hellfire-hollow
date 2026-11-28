/* Windows app: every save also goes to a file in the user's AppData folder
   (outside the .exe), and is restored from it when the game starts, so
   replacing or reinstalling the game never loses progress. */
(function(){try{const N=window.hhNative;if(!N)return;const d=N.load()||{};
 for(const k in d){try{if(localStorage.getItem(k)===null||d.__ts&&d.__ts[k])localStorage.setItem(k,d[k])}catch(e){}}
 const S=Storage.prototype,si=S.setItem,ri=S.removeItem;
 S.setItem=function(k,v){si.call(this,k,v);try{if(this===window.localStorage)N.save(String(k),String(v))}catch(e){}};
 S.removeItem=function(k){ri.call(this,k);try{if(this===window.localStorage)N.del(String(k))}catch(e){}};
 /* saves made before this version are copied to the file too */
 for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&!(k in d))try{N.save(k,localStorage.getItem(k))}catch(e){}}
}catch(e){}})();
