# doc KEY=VALUE tu stdin, ghi de vao env file (giu nguyen dong khac)
F=$HOME/kai-web/app/shared/.env.production
cp "$F" "$F.bak.$(date +%s)"
while IFS= read -r line; do
  k=${line%%=*}; v=${line#*=}
  [ -z "$k" ] && continue
  esc=$(printf '%s' "$v" | sed "s/'/'\\\\''/g")
  grep -v -E "^(export )?$k=" "$F" > "$F.tmp"; printf "%s='%s'\n" "$k" "$esc" >> "$F.tmp"; mv "$F.tmp" "$F"; echo "da dat $k"
done
chmod 600 "$F"
